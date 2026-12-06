import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "opentype.js";
import { blankProject, contoursToCommands, commandsToContours, kernKey, scaleProject, type Contour, type FontProject } from "../model";
import { buildFont } from "../export";
import { projectFromFont, glyphContours } from "../import";
import { readSfnt } from "../sfnt";

const toBuffer = (bytes: Uint8Array) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

// A square "I" and a rounded "O" made of on- and off-curve points.
const square: Contour = [
	{ x: 100, y: 0, on: true },
	{ x: 100, y: 700, on: true },
	{ x: 200, y: 700, on: true },
	{ x: 200, y: 0, on: true },
];
const ring: Contour = [
	{ x: 300, y: 0, on: true },
	{ x: 50, y: 0, on: false },
	{ x: 50, y: 700, on: false }, // two off-curve points: implied on-curve between
	{ x: 300, y: 700, on: true },
	{ x: 550, y: 700, on: false },
	{ x: 550, y: 0, on: false },
];

function testProject(): FontProject {
	const project = blankProject({ familyName: "Round Trip" });
	const set = (char: string, contours: Contour[], advanceWidth: number) => {
		const glyph = project.glyphs.find((g) => g.unicode === char.charCodeAt(0));
		if (!glyph) throw new Error(`missing ${char}`);
		glyph.contours = contours;
		glyph.advanceWidth = advanceWidth;
	};
	set("I", [square], 300);
	set("O", [ring], 600);
	set("A", [square], 640);
	set("V", [ring], 620);
	project.kerning[kernKey("A", "V")] = -80;
	return project;
}

describe("contour ↔ path conversion", () => {
	test("implied on-curve points become quadratic segments", () => {
		const cmds = contoursToCommands([ring]);
		expect(cmds[0]).toEqual({ type: "M", x: 300, y: 0 });
		expect(cmds.filter((c) => c.type === "Q")).toHaveLength(4);
		expect(cmds.at(-1)).toEqual({ type: "Z" });
	});

	test("quadratic paths convert back without loss", () => {
		const back = commandsToContours(contoursToCommands([square]));
		expect(back).toEqual([square]);
	});

	test("cubic curves are approximated with quadratics", () => {
		const contours = commandsToContours([
			{ type: "M", x: 0, y: 0 },
			{ type: "C", x1: 0, y1: 100, x2: 100, y2: 100, x: 100, y: 0 },
			{ type: "Z" },
		]);
		expect(contours[0].filter((p) => !p.on)).toHaveLength(2);
		expect(contours[0].at(-1)).toEqual({ x: 100, y: 0, on: true });
	});

	test("scaling changes units per em and outlines together", () => {
		const scaled = scaleProject(testProject(), 2048);
		const I = scaled.glyphs.find((g) => g.name === "I");
		expect(scaled.unitsPerEm).toBe(2048);
		expect(I?.advanceWidth).toBe(614);
		expect(I?.contours[0][1].y).toBe(1434);
	});
});

describe("font export round-trip", () => {
	test("TTF keeps exact outlines, metrics and kerning", async () => {
		const project = testProject();
		const bytes = await buildFont(project, "ttf");
		const tags = readSfnt(bytes).tables.map((t) => t.tag);
		expect(tags).toContain("glyf");
		expect(tags).toContain("kern");
		expect(tags).not.toContain("CFF ");

		const font = parse(toBuffer(bytes));
		expect(font.unitsPerEm).toBe(1000);
		expect(font.ascender).toBe(800);
		expect(font.descender).toBe(-200);
		// post v3 carries no names, so check .notdef by its outline instead.
		expect(glyphContours(font.glyphs.get(0))).toHaveLength(2);

		const O = font.charToGlyph("O");
		expect(O.advanceWidth).toBe(600);
		expect(glyphContours(O)).toEqual([ring]);
		expect(glyphContours(font.charToGlyph("I"))).toEqual([square]);
		expect(font.charToGlyph(" ").advanceWidth).toBe(250);

		expect(font.getKerningValue(font.charToGlyph("A"), font.charToGlyph("V"))).toBe(-80);
		// Layout uses the kerning pair.
		const withKern = font.getAdvanceWidth("AV", 1000, { kerning: true });
		const without = font.getAdvanceWidth("AV", 1000, { kerning: false });
		expect(withKern - without).toBe(-80);
	});

	test("OTF keeps metrics, shape bounds and kerning", async () => {
		const bytes = await buildFont(testProject(), "otf");
		expect(readSfnt(bytes).flavor).toBe(0x4f54544f); // "OTTO"
		const font = parse(toBuffer(bytes));
		const O = font.charToGlyph("O");
		expect(O.advanceWidth).toBe(600);
		const box = O.getBoundingBox();
		expect(box.y1).toBe(0);
		expect(box.y2).toBe(700);
		// The implied on-curve points at x = 50 and 550 are the extremes.
		expect(Math.round(box.x1)).toBe(50);
		expect(Math.round(box.x2)).toBe(550);
		expect(font.getKerningValue(font.charToGlyph("A"), font.charToGlyph("V"))).toBe(-80);
	});

	test("WOFF wraps a parseable font", async () => {
		const bytes = await buildFont(testProject(), "woff");
		expect(String.fromCharCode(...bytes.slice(0, 4))).toBe("wOFF");
		const font = parse(toBuffer(bytes));
		expect(font.charToGlyph("O").advanceWidth).toBe(600);
		expect(glyphContours(font.charToGlyph("O"))).toEqual([ring]);
	});

	test("an imported font re-exports with the same outlines", async () => {
		const file = readFileSync(join(import.meta.dir, "../../../../public/fonts/NotoSans-Regular.ttf"));
		const noto = parse(toBuffer(new Uint8Array(file)));
		const project = projectFromFont(noto, { chars: ["a", "g", "&"] });
		expect(project.glyphs.map((g) => g.name)).toEqual([".notdef", "ampersand", "a", "g"]);
		const again = parse(toBuffer(await buildFont(project, "ttf")));
		for (const char of ["a", "g", "&"]) {
			const original = noto.charToGlyph(char);
			const copy = again.charToGlyph(char);
			expect(copy.advanceWidth).toBe(original.advanceWidth as number);
			expect(glyphContours(copy)).toEqual(glyphContours(original));
		}
	});
});

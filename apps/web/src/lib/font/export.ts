/**
 * Font export. OTF (CFF outlines) comes from opentype.js; TTF swaps the CFF
 * table for glyf/loca built from the editor's quadratic contours. Kerning is
 * written as a legacy `kern` table, which every browser and OS shapes.
 */
import type * as OpenType from "opentype.js";
import { contoursToCommands, type FontProject, type GlyphData } from "./model";
import { assembleSfnt, BinaryWriter, readSfnt, sfntToWoff, type SfntTable } from "./sfnt";

type OT = typeof OpenType;

const loadOpentype = () => import("opentype.js") as Promise<OT>;

function round(v: number) {
	return Math.round(v);
}

/** Ensures .notdef comes first, as fonts require. */
function orderedGlyphs(project: FontProject): GlyphData[] {
	const notdef = project.glyphs.filter((g) => g.name === ".notdef");
	return [...notdef.slice(0, 1), ...project.glyphs.filter((g) => g.name !== ".notdef")];
}

export function toOpentypeFont(project: FontProject, ot: OT): OpenType.Font {
	const glyphs = orderedGlyphs(project).map((g) => {
		const path = new ot.Path();
		for (const c of contoursToCommands(g.contours)) {
			if (c.type === "M") path.moveTo(round(c.x), round(c.y));
			else if (c.type === "L") path.lineTo(round(c.x), round(c.y));
			else if (c.type === "Q") path.quadraticCurveTo(round(c.x1), round(c.y1), round(c.x), round(c.y));
			else if (c.type === "C") path.curveTo(round(c.x1), round(c.y1), round(c.x2), round(c.y2), round(c.x), round(c.y));
			else path.close();
		}
		return new ot.Glyph({
			name: g.name,
			unicode: g.unicode ?? undefined,
			advanceWidth: round(g.advanceWidth),
			path,
		});
	});
	return new ot.Font({
		familyName: project.familyName || "Untitled",
		styleName: project.styleName || "Regular",
		unitsPerEm: project.unitsPerEm,
		ascender: round(project.ascender),
		descender: round(project.descender),
		glyphs,
	});
}

export function kernTable(project: FontProject): SfntTable | null {
	const index = new Map(orderedGlyphs(project).map((g, i) => [g.name, i]));
	const pairs: [number, number, number][] = [];
	for (const [key, value] of Object.entries(project.kerning)) {
		const [l, r] = key.split("|");
		const li = index.get(l);
		const ri = index.get(r);
		if (li === undefined || ri === undefined || !value) continue;
		pairs.push([li, ri, round(value)]);
	}
	if (pairs.length === 0) return null;
	pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
	const n = Math.min(pairs.length, 10_000);
	const log2 = Math.floor(Math.log2(n));
	const searchRange = 2 ** log2 * 6;
	const w = new BinaryWriter();
	w.u16(0).u16(1); // version, nTables
	w.u16(0).u16(14 + n * 6).u16(0x0001); // subtable version, length, coverage: horizontal, format 0
	w.u16(n).u16(searchRange).u16(log2).u16(n * 6 - searchRange);
	for (const [l, r, v] of pairs.slice(0, n)) w.u16(l).u16(r).i16(v);
	return { tag: "kern", data: w.toBytes() };
}

/** glyf + loca (long offsets) and the matching maxp 1.0 table. */
export function glyfTables(project: FontProject): { glyf: SfntTable; loca: SfntTable; maxp: SfntTable } {
	const glyf = new BinaryWriter();
	const offsets: number[] = [];
	let maxPoints = 0;
	let maxContours = 0;
	const glyphs = orderedGlyphs(project);
	for (const g of glyphs) {
		offsets.push(glyf.length);
		const contours = g.contours.filter((c) => c.length >= 2);
		if (contours.length === 0) continue;
		const points = contours.flat().map((p) => ({ x: round(p.x), y: round(p.y), on: p.on }));
		maxPoints = Math.max(maxPoints, points.length);
		maxContours = Math.max(maxContours, contours.length);
		const xs = points.map((p) => p.x);
		const ys = points.map((p) => p.y);
		glyf.i16(contours.length).i16(Math.min(...xs)).i16(Math.min(...ys)).i16(Math.max(...xs)).i16(Math.max(...ys));
		let end = -1;
		for (const c of contours) {
			end += c.length;
			glyf.u16(end);
		}
		glyf.u16(0); // no instructions
		for (const p of points) glyf.u8(p.on ? 1 : 0); // full 16-bit deltas
		let prev = 0;
		for (const p of points) {
			glyf.i16(p.x - prev);
			prev = p.x;
		}
		prev = 0;
		for (const p of points) {
			glyf.i16(p.y - prev);
			prev = p.y;
		}
		glyf.pad4();
	}
	offsets.push(glyf.length);
	const loca = new BinaryWriter();
	for (const o of offsets) loca.u32(o);
	const maxp = new BinaryWriter();
	maxp.u32(0x00010000).u16(glyphs.length).u16(maxPoints).u16(maxContours).u16(0).u16(0);
	maxp.u16(2); // maxZones
	for (let i = 0; i < 8; i++) maxp.u16(0);
	maxp.u16(0); // maxComponentDepth
	return {
		glyf: { tag: "glyf", data: glyf.toBytes() },
		loca: { tag: "loca", data: loca.toBytes() },
		maxp: { tag: "maxp", data: maxp.toBytes() },
	};
}

export async function buildOtf(project: FontProject): Promise<Uint8Array> {
	const ot = await loadOpentype();
	const font = toOpentypeFont(project, ot);
	const { flavor, tables } = readSfnt(new Uint8Array(font.toArrayBuffer()));
	const kern = kernTable(project);
	return assembleSfnt(flavor, kern ? [...tables.filter((t) => t.tag !== "kern"), kern] : tables);
}

export async function buildTtf(project: FontProject): Promise<Uint8Array> {
	const ot = await loadOpentype();
	const font = toOpentypeFont(project, ot);
	const { tables } = readSfnt(new Uint8Array(font.toArrayBuffer()));
	const { glyf, loca, maxp } = glyfTables(project);
	const kept = tables
		.filter((t) => !["CFF ", "CFF2", "maxp", "kern", "VORG"].includes(t.tag))
		.map((t) => {
			if (t.tag !== "head") return t;
			const head = t.data.slice();
			new DataView(head.buffer).setInt16(50, 1); // indexToLocFormat: long
			return { tag: "head", data: head };
		});
	const kern = kernTable(project);
	return assembleSfnt(0x00010000, [...kept, glyf, loca, maxp, ...(kern ? [kern] : [])]);
}

export type FontFormat = "otf" | "ttf" | "woff";

export async function buildFont(project: FontProject, format: FontFormat): Promise<Uint8Array> {
	if (format === "otf") return buildOtf(project);
	if (format === "ttf") return buildTtf(project);
	return sfntToWoff(await buildTtf(project));
}

export const FONT_MIME: Record<FontFormat, string> = {
	otf: "font/otf",
	ttf: "font/ttf",
	woff: "font/woff",
};

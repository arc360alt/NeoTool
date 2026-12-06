/**
 * The font editor's document model. Outlines are TrueType-style quadratic
 * contours: closed loops of on-curve and off-curve points, where two
 * consecutive off-curve points imply an on-curve point halfway between.
 */
import { nanoid } from "nanoid";

export type Point = { x: number; y: number; on: boolean };
export type Contour = Point[];

export type GlyphData = {
	id: string;
	name: string;
	unicode: number | null;
	advanceWidth: number;
	contours: Contour[];
};

export type FontProject = {
	id: string;
	familyName: string;
	styleName: string;
	unitsPerEm: number;
	ascender: number;
	descender: number;
	xHeight: number;
	capHeight: number;
	glyphs: GlyphData[];
	/** "leftGlyphName|rightGlyphName" → adjustment in font units. */
	kerning: Record<string, number>;
	updatedAt: number;
};

export type PathCommand =
	| { type: "M"; x: number; y: number }
	| { type: "L"; x: number; y: number }
	| { type: "Q"; x1: number; y1: number; x: number; y: number }
	| { type: "C"; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
	| { type: "Z" };

const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, on: true });

/** Quadratic contours → path commands (M/L/Q/Z). */
export function contoursToCommands(contours: Contour[]): PathCommand[] {
	const out: PathCommand[] = [];
	for (const contour of contours) {
		if (contour.length < 2) continue;
		const n = contour.length;
		let startIndex = contour.findIndex((p) => p.on);
		let start: Point;
		let points: Point[];
		if (startIndex === -1) {
			// All off-curve: start at the implied point between the last and first.
			start = mid(contour[n - 1], contour[0]);
			points = contour;
			startIndex = 0;
		} else {
			start = contour[startIndex];
			points = [...contour.slice(startIndex + 1), ...contour.slice(0, startIndex)];
		}
		out.push({ type: "M", x: start.x, y: start.y });
		let pending: Point | null = null;
		for (const p of [...points, start]) {
			if (p.on) {
				if (pending) out.push({ type: "Q", x1: pending.x, y1: pending.y, x: p.x, y: p.y });
				else out.push({ type: "L", x: p.x, y: p.y });
				pending = null;
			} else {
				if (pending) {
					const m = mid(pending, p);
					out.push({ type: "Q", x1: pending.x, y1: pending.y, x: m.x, y: m.y });
				}
				pending = p;
			}
		}
		if (pending) out.push({ type: "Q", x1: pending.x, y1: pending.y, x: start.x, y: start.y });
		// Drop a closing line that only returns to the start point.
		const last = out[out.length - 1];
		if (last.type === "L" && last.x === start.x && last.y === start.y) out.pop();
		out.push({ type: "Z" });
	}
	return out;
}

/** SVG path data in font units (y up). Flip with a transform when drawing. */
export function commandsToSvg(commands: PathCommand[]): string {
	const r = (v: number) => Math.round(v * 100) / 100;
	return commands
		.map((c) => {
			switch (c.type) {
				case "M":
				case "L":
					return `${c.type}${r(c.x)} ${r(c.y)}`;
				case "Q":
					return `Q${r(c.x1)} ${r(c.y1)} ${r(c.x)} ${r(c.y)}`;
				case "C":
					return `C${r(c.x1)} ${r(c.y1)} ${r(c.x2)} ${r(c.y2)} ${r(c.x)} ${r(c.y)}`;
				case "Z":
					return "Z";
			}
		})
		.join("");
}

export function glyphSvgPath(glyph: Pick<GlyphData, "contours">): string {
	return commandsToSvg(contoursToCommands(glyph.contours));
}

/**
 * Path commands (possibly cubic, e.g. from a CFF font) → quadratic
 * contours. Each cubic is split in two and each half approximated by one
 * quadratic, which is close enough for editing.
 */
export function commandsToContours(commands: PathCommand[]): Contour[] {
	const contours: Contour[] = [];
	let current: Contour = [];
	let pen = { x: 0, y: 0 };
	let start = { x: 0, y: 0 };
	const close = () => {
		if (current.length > 1) {
			const first = current[0];
			const last = current[current.length - 1];
			if (last.on && first.on && last.x === first.x && last.y === first.y) current.pop();
		}
		if (current.length >= 2) contours.push(current);
		current = [];
	};
	for (const c of commands) {
		if (c.type === "M") {
			close();
			current.push({ x: c.x, y: c.y, on: true });
			pen = start = { x: c.x, y: c.y };
		} else if (c.type === "L") {
			current.push({ x: c.x, y: c.y, on: true });
			pen = { x: c.x, y: c.y };
		} else if (c.type === "Q") {
			current.push({ x: c.x1, y: c.y1, on: false }, { x: c.x, y: c.y, on: true });
			pen = { x: c.x, y: c.y };
		} else if (c.type === "C") {
			for (const q of cubicToQuads(pen, { x: c.x1, y: c.y1 }, { x: c.x2, y: c.y2 }, { x: c.x, y: c.y })) {
				current.push({ x: q.cx, y: q.cy, on: false }, { x: q.x, y: q.y, on: true });
			}
			pen = { x: c.x, y: c.y };
		} else if (c.type === "Z") {
			pen = start;
			close();
		}
	}
	close();
	return contours.map((contour) => contour.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y), on: p.on })));
}

type XY = { x: number; y: number };

function cubicToQuads(p0: XY, p1: XY, p2: XY, p3: XY) {
	const lerp = (a: XY, b: XY, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
	// De Casteljau split at t = 0.5.
	const a = lerp(p0, p1, 0.5);
	const b = lerp(p1, p2, 0.5);
	const c = lerp(p2, p3, 0.5);
	const d = lerp(a, b, 0.5);
	const e = lerp(b, c, 0.5);
	const m = lerp(d, e, 0.5);
	const quad = (q0: XY, q1: XY, q2: XY, q3: XY) => ({
		cx: (3 * (q1.x + q2.x) - q0.x - q3.x) / 4,
		cy: (3 * (q1.y + q2.y) - q0.y - q3.y) / 4,
		x: q3.x,
		y: q3.y,
	});
	return [quad(p0, a, d, m), quad(m, e, c, p3)];
}

/** Printable ASCII: A–Z, a–z, 0–9, space and basic punctuation. */
export const TEMPLATE_CHARS = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));

const NAMED: Record<string, string> = {
	" ": "space", "!": "exclam", '"': "quotedbl", "#": "numbersign", $: "dollar", "%": "percent",
	"&": "ampersand", "'": "quotesingle", "(": "parenleft", ")": "parenright", "*": "asterisk",
	"+": "plus", ",": "comma", "-": "hyphen", ".": "period", "/": "slash", ":": "colon",
	";": "semicolon", "<": "less", "=": "equal", ">": "greater", "?": "question", "@": "at",
	"[": "bracketleft", "\\": "backslash", "]": "bracketright", "^": "asciicircum", _: "underscore",
	"`": "grave", "{": "braceleft", "|": "bar", "}": "braceright", "~": "asciitilde",
	"0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six",
	"7": "seven", "8": "eight", "9": "nine",
};

export function glyphNameFor(char: string): string {
	if (NAMED[char]) return NAMED[char];
	if (/^[A-Za-z]$/.test(char)) return char;
	return `uni${char.codePointAt(0)?.toString(16).toUpperCase().padStart(4, "0")}`;
}

/** The .notdef box every font needs at glyph index 0. */
export function notdefGlyph(upm: number, capHeight: number): GlyphData {
	const w = Math.round(upm * 0.5);
	const m = Math.round(upm * 0.05);
	const t = Math.round(upm * 0.05);
	const box = (x0: number, y0: number, x1: number, y1: number, cw: boolean): Contour => {
		const pts = [
			{ x: x0, y: y0, on: true },
			{ x: x0, y: y1, on: true },
			{ x: x1, y: y1, on: true },
			{ x: x1, y: y0, on: true },
		];
		return cw ? pts : pts.reverse();
	};
	return {
		id: nanoid(8),
		name: ".notdef",
		unicode: null,
		advanceWidth: w + m * 2,
		contours: [box(m, 0, m + w, capHeight, true), box(m + t, t, m + w - t, capHeight - t, false)],
	};
}

export function blankProject({
	familyName = "My Font",
	unitsPerEm = 1000,
}: { familyName?: string; unitsPerEm?: number } = {}): FontProject {
	const s = unitsPerEm / 1000;
	const capHeight = Math.round(700 * s);
	return {
		id: nanoid(),
		familyName,
		styleName: "Regular",
		unitsPerEm,
		ascender: Math.round(800 * s),
		descender: Math.round(-200 * s),
		xHeight: Math.round(500 * s),
		capHeight,
		glyphs: [
			notdefGlyph(unitsPerEm, capHeight),
			...TEMPLATE_CHARS.map((char) => ({
				id: nanoid(8),
				name: glyphNameFor(char),
				unicode: char.codePointAt(0) ?? null,
				advanceWidth: Math.round((char === " " ? 250 : 600) * s),
				contours: [],
			})),
		],
		kerning: {},
		updatedAt: Date.now(),
	};
}

/** Scales every outline and metric, e.g. when units per em change. */
export function scaleProject(project: FontProject, unitsPerEm: number): FontProject {
	const k = unitsPerEm / project.unitsPerEm;
	const r = (v: number) => Math.round(v * k);
	return {
		...project,
		unitsPerEm,
		ascender: r(project.ascender),
		descender: r(project.descender),
		xHeight: r(project.xHeight),
		capHeight: r(project.capHeight),
		glyphs: project.glyphs.map((g) => ({
			...g,
			advanceWidth: r(g.advanceWidth),
			contours: g.contours.map((c) => c.map((p) => ({ ...p, x: r(p.x), y: r(p.y) }))),
		})),
		kerning: Object.fromEntries(Object.entries(project.kerning).map(([k2, v]) => [k2, r(v)])),
	};
}

export function kernKey(left: string, right: string) {
	return `${left}|${right}`;
}

/** Common Latin kerning pairs offered as a starting point. */
export const COMMON_KERN_PAIRS = [
	"AV", "AW", "AY", "AT", "Av", "Aw", "Ay", "FA", "Fa", "Fo", "LT", "LV", "LW", "LY", "PA",
	"Pa", "Po", "TA", "Ta", "Te", "To", "Tr", "Tu", "Ty", "VA", "Va", "Ve", "Vo", "WA", "Wa",
	"We", "Wo", "YA", "Ya", "Ye", "Yo", "ky", "rv", "ry", "vy", "yo", "f.", "r.", "y.", "P.",
];

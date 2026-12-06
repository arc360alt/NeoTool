/** Converts parsed fonts (opentype.js) into editable projects. */
import type * as OpenType from "opentype.js";
import { nanoid } from "nanoid";
import { commandsToContours, kernKey, type Contour, type FontProject, type GlyphData, type PathCommand } from "./model";

type OTGlyph = OpenType.Glyph & {
	points?: { x: number; y: number; onCurve: boolean; lastPointOfContour: boolean }[];
};

/** TrueType glyphs keep their exact points; CFF curves are approximated. */
export function glyphContours(glyph: OTGlyph): Contour[] {
	// Touch the path so lazily parsed TrueType points are loaded.
	const path = glyph.path as OpenType.Path;
	if (glyph.points && glyph.points.length > 0) {
		const contours: Contour[] = [];
		let current: Contour = [];
		for (const p of glyph.points) {
			current.push({ x: p.x, y: p.y, on: p.onCurve });
			if (p.lastPointOfContour) {
				contours.push(current);
				current = [];
			}
		}
		if (current.length) contours.push(current);
		return contours;
	}
	return commandsToContours((path?.commands ?? []) as PathCommand[]);
}

function familyOf(font: OpenType.Font): { family: string; style: string } {
	const names = font.names as unknown as Record<string, Record<string, Record<string, string>>>;
	const pick = (key: string) =>
		(font.names as unknown as Record<string, Record<string, string>>)[key]?.en ??
		names.windows?.[key]?.en ??
		names.macintosh?.[key]?.en;
	return { family: pick("fontFamily") ?? "Imported", style: pick("fontSubfamily") ?? "Regular" };
}

/**
 * Builds a project from a font. With `chars`, only those characters are
 * copied (used to seed new fonts from the sample font).
 */
export function projectFromFont(font: OpenType.Font, options: { chars?: string[] } = {}): FontProject {
	const { family, style } = familyOf(font);
	const os2 = (font.tables as Record<string, Record<string, number>>).os2;
	const wanted = options.chars ? new Set(options.chars.map((c) => c.codePointAt(0))) : null;
	const glyphs: GlyphData[] = [];
	const nameByIndex = new Map<number, string>();
	const used = new Set<string>();
	for (let i = 0; i < font.glyphs.length; i++) {
		const g = font.glyphs.get(i) as OTGlyph;
		if (i !== 0 && wanted && (g.unicode === undefined || !wanted.has(g.unicode))) continue;
		if (i !== 0 && !wanted && g.unicode === undefined) continue;
		let name = i === 0 ? ".notdef" : g.name || `glyph${i}`;
		if (used.has(name)) name = `${name}.${i}`;
		used.add(name);
		nameByIndex.set(i, name);
		glyphs.push({
			id: nanoid(8),
			name,
			unicode: i === 0 ? null : (g.unicode ?? null),
			advanceWidth: Math.round(g.advanceWidth ?? font.unitsPerEm / 2),
			contours: glyphContours(g),
		});
		if (glyphs.length > 1500) break; // Keep the editor responsive.
	}
	const kerning: Record<string, number> = {};
	const pairs = (font as unknown as { kerningPairs?: Record<string, number> }).kerningPairs ?? {};
	for (const [key, value] of Object.entries(pairs)) {
		const [l, r] = key.split(",").map(Number);
		const ln = nameByIndex.get(l);
		const rn = nameByIndex.get(r);
		if (ln && rn && value) kerning[kernKey(ln, rn)] = value;
	}
	return {
		id: nanoid(),
		familyName: family,
		styleName: style,
		unitsPerEm: font.unitsPerEm,
		ascender: font.ascender,
		descender: font.descender,
		xHeight: os2?.sxHeight || Math.round(font.unitsPerEm * 0.5),
		capHeight: os2?.sCapHeight || Math.round(font.unitsPerEm * 0.7),
		glyphs,
		kerning,
		updatedAt: Date.now(),
	};
}

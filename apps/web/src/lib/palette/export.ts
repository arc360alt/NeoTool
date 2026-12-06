/** Palette export formats. All functions are pure so they can be tested. */
import { hexToRgb, paletteNames } from "./color";
import { tintsAndShades } from "./scale";

export type ExportPalette = { name: string; colors: string[] };

export const EXPORT_FORMATS = [
	{ id: "css", label: "CSS variables", ext: "css" },
	{ id: "tailwind", label: "Tailwind v4 (@theme)", ext: "css" },
	{ id: "tailwind3", label: "Tailwind v3 config", ext: "js" },
	{ id: "json", label: "JSON", ext: "json" },
	{ id: "svg", label: "SVG swatches", ext: "svg" },
	{ id: "png", label: "PNG swatches", ext: "png" },
	{ id: "ase", label: "Adobe Swatch (.ase)", ext: "ase" },
] as const;

export type ExportFormat = (typeof EXPORT_FORMATS)[number]["id"];

export function slugify(name: string): string {
	return (
		name
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "") || "palette"
	);
}

export function toCssVariables({ colors }: ExportPalette): string {
	const names = paletteNames(colors);
	const lines = colors.map((hex, i) => `  --color-${names[i]}: ${hex};`);
	return `:root {\n${lines.join("\n")}\n}\n`;
}

/** Tailwind v4: each colour becomes a full 50–950 scale in `@theme`. */
export function toTailwindTheme({ colors }: ExportPalette): string {
	const names = paletteNames(colors);
	const blocks = colors.map((hex, i) =>
		tintsAndShades(hex)
			.map(({ step, hex: shade }) => `  --color-${names[i]}-${step}: ${shade};`)
			.join("\n"),
	);
	return `@theme {\n${blocks.join("\n\n")}\n}\n`;
}

export function toTailwindConfig({ colors }: ExportPalette): string {
	const names = paletteNames(colors);
	const entries = colors.map((hex, i) => {
		const shades = tintsAndShades(hex)
			.map(({ step, hex: shade }) => `          ${step}: "${shade}",`)
			.join("\n");
		return `        "${names[i]}": {\n          DEFAULT: "${hex}",\n${shades}\n        },`;
	});
	return `/** @type {import('tailwindcss').Config} */\nmodule.exports = {\n  theme: {\n    extend: {\n      colors: {\n${entries.join("\n")}\n      },\n    },\n  },\n};\n`;
}

export function toJson({ name, colors }: ExportPalette): string {
	const names = paletteNames(colors);
	return `${JSON.stringify(
		{
			name,
			colors: colors.map((hex, i) => ({ name: names[i], hex, rgb: hexToRgb(hex) })),
		},
		null,
		2,
	)}\n`;
}

export function toSvg({ name, colors }: ExportPalette, swatch = 120): string {
	const width = swatch * colors.length;
	const rects = colors
		.map((hex, i) => `  <rect x="${i * swatch}" y="0" width="${swatch}" height="${swatch}" fill="${hex}"/>`)
		.join("\n");
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${swatch}" viewBox="0 0 ${width} ${swatch}">\n  <title>${escapeXml(name)}</title>\n${rects}\n</svg>\n`;
}

function escapeXml(text: string): string {
	return text.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/**
 * Adobe Swatch Exchange (ASE) v1.0: a group block wrapping one RGB global
 * colour entry per swatch. Big-endian; names are UTF-16BE with a null.
 */
export function toAse({ name, colors }: ExportPalette): Uint8Array {
	const names = paletteNames(colors);
	const chunks: number[] = [];
	const u16 = (v: number) => chunks.push((v >> 8) & 255, v & 255);
	const u32 = (v: number) => chunks.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
	const f32 = (v: number) => {
		const view = new DataView(new ArrayBuffer(4));
		view.setFloat32(0, v);
		for (let i = 0; i < 4; i++) chunks.push(view.getUint8(i));
	};
	const str = (s: string) => {
		u16(s.length + 1);
		for (let i = 0; i < s.length; i++) u16(s.charCodeAt(i));
		u16(0);
	};

	chunks.push(0x41, 0x53, 0x45, 0x46); // "ASEF"
	u16(1);
	u16(0);
	u32(colors.length + 2); // group start + colours + group end

	u16(0xc001);
	u32(2 + (name.length + 1) * 2);
	str(name);

	colors.forEach((hex, i) => {
		const label = names[i];
		const { r, g, b } = hexToRgb(hex);
		u16(0x0001);
		u32(2 + (label.length + 1) * 2 + 4 + 12 + 2);
		str(label);
		chunks.push(0x52, 0x47, 0x42, 0x20); // "RGB "
		f32(r / 255);
		f32(g / 255);
		f32(b / 255);
		u16(0); // global
	});

	u16(0xc002);
	u32(0);
	return new Uint8Array(chunks);
}

/** Reads RGB colour entries from an ASE file (CMYK/LAB/Gray are skipped). */
export function parseAse(bytes: Uint8Array): { name?: string; colors: string[] } {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const sig = String.fromCharCode(...bytes.slice(0, 4));
	if (sig !== "ASEF") throw new Error("Not an ASE file");
	const count = view.getUint32(8);
	let offset = 12;
	let groupName: string | undefined;
	const colors: string[] = [];
	const readStr = (at: number) => {
		const len = view.getUint16(at);
		let s = "";
		for (let i = 0; i < len - 1; i++) s += String.fromCharCode(view.getUint16(at + 2 + i * 2));
		return { s, size: 2 + len * 2 };
	};
	for (let i = 0; i < count && offset < bytes.length; i++) {
		const type = view.getUint16(offset);
		const length = view.getUint32(offset + 2);
		const body = offset + 6;
		if (type === 0xc001 && length > 0) groupName ??= readStr(body).s;
		if (type === 0x0001) {
			const { size } = readStr(body);
			const model = String.fromCharCode(...bytes.slice(body + size, body + size + 4));
			if (model === "RGB ") {
				const at = body + size + 4;
				const channel = (k: number) =>
					Math.round(view.getFloat32(at + k * 4) * 255)
						.toString(16)
						.padStart(2, "0");
				colors.push(`#${channel(0)}${channel(1)}${channel(2)}`);
			}
		}
		offset = body + length;
	}
	return { name: groupName, colors };
}

export function exportText(format: Exclude<ExportFormat, "png" | "ase">, palette: ExportPalette): string {
	switch (format) {
		case "css":
			return toCssVariables(palette);
		case "tailwind":
			return toTailwindTheme(palette);
		case "tailwind3":
			return toTailwindConfig(palette);
		case "json":
			return toJson(palette);
		case "svg":
			return toSvg(palette);
	}
}

/** Colour conversions and formatting for the Palette tool (built on culori). */
import { clampChroma, converter, formatHex, parse } from "culori";

const toRgb = converter("rgb");
const toHsl = converter("hsl");
const toOklch = converter("oklch");

export type Rgb255 = { r: number; g: number; b: number };
export type Hsl = { h: number; s: number; l: number };
export type Oklch = { l: number; c: number; h: number };

/** Normalises any CSS colour (or bare hex) to lowercase `#rrggbb`, or null. */
export function normalizeHex(input: string): string | null {
	const raw = input.trim();
	if (!raw) return null;
	const candidate = /^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(raw) ? `#${raw}` : raw;
	const color = parse(candidate);
	if (!color) return null;
	return formatHex(color).toLowerCase();
}

export function isHex(value: string): boolean {
	return /^#[0-9a-f]{6}$/i.test(value);
}

export function hexToRgb(hex: string): Rgb255 {
	const value = Number.parseInt(hex.replace("#", ""), 16);
	return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

export function rgbToHex({ r, g, b }: Rgb255): string {
	const part = (n: number) =>
		Math.round(Math.min(255, Math.max(0, n)))
			.toString(16)
			.padStart(2, "0");
	return `#${part(r)}${part(g)}${part(b)}`;
}

export function hexToHsl(hex: string): Hsl {
	const c = toHsl(hex);
	return { h: c?.h ?? 0, s: c?.s ?? 0, l: c?.l ?? 0 };
}

export function hslToHex({ h, s, l }: Hsl): string {
	return formatHex({ mode: "hsl", h, s, l }).toLowerCase();
}

export function hexToOklch(hex: string): Oklch {
	const c = toOklch(hex);
	return { l: c?.l ?? 0, c: c?.c ?? 0, h: c?.h ?? 0 };
}

/** OKLCH → hex, reducing chroma to stay inside sRGB. */
export function oklchToHex({ l, c, h }: Oklch): string {
	const clamped = clampChroma(
		{ mode: "oklch", l: Math.min(1, Math.max(0, l)), c: Math.max(0, c), h },
		"oklch",
	);
	return formatHex(clamped).toLowerCase();
}

export function formatRgb(hex: string): string {
	const { r, g, b } = hexToRgb(hex);
	return `rgb(${r} ${g} ${b})`;
}

export function formatHsl(hex: string): string {
	const { h, s, l } = hexToHsl(hex);
	return `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;
}

export function formatOklch(hex: string): string {
	const { l, c, h } = hexToOklch(hex);
	return `oklch(${(l * 100).toFixed(1)}% ${c.toFixed(3)} ${Math.round(h)})`;
}

/** Linear-light sRGB channel (0–1). */
export function srgbToLinear(channel: number): number {
	return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

export function linearToSrgb(channel: number): number {
	const c = Math.min(1, Math.max(0, channel));
	return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
}

/** Black or white, whichever reads better on the given background. */
export function readableTextColor(hex: string): "#000000" | "#ffffff" {
	const { r, g, b } = hexToRgb(hex);
	const y =
		0.2126 * srgbToLinear(r / 255) +
		0.7152 * srgbToLinear(g / 255) +
		0.0722 * srgbToLinear(b / 255);
	return y > 0.179 ? "#000000" : "#ffffff";
}

/** Upper HSL-hue bound for each family, matched to Tailwind's palette. */
const HUE_NAMES: [number, string][] = [
	[18, "red"],
	[33, "orange"],
	[42, "amber"],
	[62, "yellow"],
	[95, "lime"],
	[152, "green"],
	[166, "emerald"],
	[182, "teal"],
	[195, "cyan"],
	[213, "sky"],
	[232, "blue"],
	[250, "indigo"],
	[265, "violet"],
	[285, "purple"],
	[310, "fuchsia"],
	[340, "pink"],
	[355, "rose"],
	[361, "red"],
];

/** A short family name for a colour, e.g. "sky" or "gray". */
export function colorFamily(hex: string): string {
	const { l, c, h } = hexToOklch(hex);
	if (c < 0.03) {
		if (l > 0.97) return "white";
		if (l < 0.12) return "black";
		return "gray";
	}
	const hsl = hexToHsl(hex).h;
	const hue = Number.isFinite(hsl) ? hsl : h;
	for (const [max, name] of HUE_NAMES) if (hue < max) return name;
	return "red";
}

/** Unique, CSS-safe names for a list of colours: `sky`, `sky-2`, … */
export function paletteNames(colors: string[]): string[] {
	const counts = new Map<string, number>();
	return colors.map((hex) => {
		const family = colorFamily(hex);
		const n = (counts.get(family) ?? 0) + 1;
		counts.set(family, n);
		return n === 1 ? family : `${family}-${n}`;
	});
}

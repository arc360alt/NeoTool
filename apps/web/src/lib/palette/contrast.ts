/** WCAG 2.x contrast and APCA (SAPC 0.0.98G-4g) lightness contrast. */
import { hexToOklch, hexToRgb, oklchToHex, srgbToLinear } from "./color";

export function relativeLuminance(hex: string): number {
	const { r, g, b } = hexToRgb(hex);
	return (
		0.2126 * srgbToLinear(r / 255) +
		0.7152 * srgbToLinear(g / 255) +
		0.0722 * srgbToLinear(b / 255)
	);
}

/** WCAG 2.x contrast ratio, 1–21. Order doesn't matter. */
export function contrastRatio(a: string, b: string): number {
	const la = relativeLuminance(a);
	const lb = relativeLuminance(b);
	const [hi, lo] = la > lb ? [la, lb] : [lb, la];
	return (hi + 0.05) / (lo + 0.05);
}

export type WcagLevels = {
	aaNormal: boolean;
	aaLarge: boolean;
	aaaNormal: boolean;
	aaaLarge: boolean;
	/** UI components and graphical objects (1.4.11). */
	nonText: boolean;
};

export function wcagLevels(ratio: number): WcagLevels {
	return {
		aaNormal: ratio >= 4.5,
		aaLarge: ratio >= 3,
		aaaNormal: ratio >= 7,
		aaaLarge: ratio >= 4.5,
		nonText: ratio >= 3,
	};
}

function apcaY(hex: string): number {
	const { r, g, b } = hexToRgb(hex);
	const y =
		0.2126729 * (r / 255) ** 2.4 +
		0.7151522 * (g / 255) ** 2.4 +
		0.072175 * (b / 255) ** 2.4;
	const blkThrs = 0.022;
	return y < blkThrs ? y + (blkThrs - y) ** 1.414 : y;
}

/**
 * APCA lightness contrast (Lc) of `text` on `background`. Positive for dark
 * text on light backgrounds, negative for light on dark. |Lc| 75+ suits body
 * text, 60+ larger text, 45+ headlines, 30+ non-text.
 */
export function apcaContrast(text: string, background: string): number {
	const yTxt = apcaY(text);
	const yBg = apcaY(background);
	if (Math.abs(yBg - yTxt) < 0.0005) return 0;
	let out: number;
	if (yBg > yTxt) {
		const sapc = (yBg ** 0.56 - yTxt ** 0.57) * 1.14;
		out = sapc < 0.1 ? 0 : sapc - 0.027;
	} else {
		const sapc = (yBg ** 0.65 - yTxt ** 0.62) * 1.14;
		out = sapc > -0.1 ? 0 : sapc + 0.027;
	}
	return out * 100;
}

export function apcaRating(lc: number): string {
	const v = Math.abs(lc);
	if (v >= 90) return "Preferred for body text";
	if (v >= 75) return "Body text";
	if (v >= 60) return "Large or bold text";
	if (v >= 45) return "Headlines";
	if (v >= 30) return "Non-text, placeholder";
	if (v >= 15) return "Dividers only";
	return "Not readable";
}

/**
 * The colour closest to `fg` (same hue and chroma, nearest lightness) that
 * reaches `target` contrast against `bg`. Returns `fg` if it already passes.
 */
export function nearestPassingColor(fg: string, bg: string, target = 4.5): string | null {
	if (contrastRatio(fg, bg) >= target) return fg.toLowerCase();
	const base = hexToOklch(fg);
	const step = 0.005;
	for (let d = step; d <= 1; d += step) {
		for (const dir of [-1, 1]) {
			const l = base.l + d * dir;
			if (l < 0 || l > 1) continue;
			const candidate = oklchToHex({ l, c: base.c, h: base.h });
			if (contrastRatio(candidate, bg) >= target) return candidate;
		}
	}
	// Only pure black or white can reach very high targets.
	for (const fallback of ["#000000", "#ffffff"]) {
		if (contrastRatio(fallback, bg) >= target) return fallback;
	}
	return null;
}

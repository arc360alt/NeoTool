/** Tailwind-style 50–950 tint/shade scales, generated in OKLCH. */
import { hexToOklch, oklchToHex } from "./color";

export const SCALE_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
export type ScaleStep = (typeof SCALE_STEPS)[number];

/** Target lightness per step, close to Tailwind v4's default palette. */
const LIGHTNESS = [0.975, 0.94, 0.885, 0.81, 0.71, 0.63, 0.54, 0.46, 0.39, 0.33, 0.25];
/** Chroma multiplier per step: muted near white and black. */
const CHROMA = [0.12, 0.25, 0.45, 0.7, 0.92, 1, 0.98, 0.88, 0.76, 0.64, 0.5];

export type ScaleEntry = { step: ScaleStep; hex: string };

/**
 * Builds a scale around `hex`. The step whose target lightness is closest
 * to the input is the input colour exactly, so the scale always contains it.
 */
export function tintsAndShades(hex: string): ScaleEntry[] {
	const base = hexToOklch(hex);
	const anchor = nearestStepIndex(base.l);
	// Shift the curve so the anchor lands on the input's lightness.
	const dl = base.l - LIGHTNESS[anchor];
	const peakChroma = base.c / CHROMA[anchor];
	return SCALE_STEPS.map((step, i) => {
		if (i === anchor) return { step, hex: hex.toLowerCase() };
		// Fade the shift out towards the ends so 50 stays near white, 950 near black.
		const fade = 1 - Math.abs(i - anchor) / SCALE_STEPS.length;
		const l = LIGHTNESS[i] + dl * fade;
		return {
			step,
			hex: oklchToHex({ l, c: peakChroma * CHROMA[i], h: base.h }),
		};
	});
}

export function nearestStepIndex(lightness: number): number {
	let best = 0;
	for (let i = 1; i < LIGHTNESS.length; i++) {
		if (Math.abs(LIGHTNESS[i] - lightness) < Math.abs(LIGHTNESS[best] - lightness)) {
			best = i;
		}
	}
	return best;
}

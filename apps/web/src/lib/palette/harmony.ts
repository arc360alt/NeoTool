/** Palette generation from colour harmonies, done in OKLCH. */
import { hexToOklch, oklchToHex, type Oklch } from "./color";
import type { Rng } from "./random";

export const HARMONIES = [
	"random",
	"analogous",
	"complementary",
	"triadic",
	"split",
	"tetradic",
	"monochrome",
] as const;

export type Harmony = (typeof HARMONIES)[number];

export const HARMONY_LABELS: Record<Harmony, string> = {
	random: "Surprise me",
	analogous: "Analogous",
	complementary: "Complementary",
	triadic: "Triadic",
	split: "Split complementary",
	tetradic: "Tetradic",
	monochrome: "Monochrome",
};

/** Hue offsets (degrees) that define each harmony. */
export const HARMONY_OFFSETS: Record<Exclude<Harmony, "random">, number[]> = {
	analogous: [0, 30, -30, 15, -15],
	complementary: [0, 180],
	triadic: [0, 120, 240],
	split: [0, 150, 210],
	tetradic: [0, 90, 180, 270],
	monochrome: [0],
};

export function wrapHue(h: number): number {
	return ((h % 360) + 360) % 360;
}

/** A pleasant random colour: mid lightness, moderate chroma. */
export function randomColor(rng: Rng): string {
	return oklchToHex({
		l: 0.45 + rng() * 0.4,
		c: 0.06 + rng() * 0.13,
		h: rng() * 360,
	});
}

/**
 * Colours for a harmony around `base`. The first colour is the base itself;
 * repeated hues get lighter/darker variants so all `count` colours differ.
 */
export function harmonyColors({
	base,
	harmony,
	count,
	rng,
}: {
	base: string;
	harmony: Exclude<Harmony, "random">;
	count: number;
	rng: Rng;
}): string[] {
	const b = hexToOklch(base);
	const offsets = HARMONY_OFFSETS[harmony];
	const colors: string[] = [base];

	if (harmony === "monochrome") {
		// Evenly spaced lightness from dark to light, nudged away from the base.
		for (let i = 1; i < count; i++) {
			let l = 0.28 + (i / count) * 0.66;
			if (Math.abs(l - b.l) < 0.06) l += l > b.l ? 0.06 : -0.06;
			colors.push(oklchToHex({ l, c: b.c * (0.6 + rng() * 0.4), h: b.h }));
		}
		return colors.slice(0, count);
	}

	for (let i = 1; i < count; i++) {
		const offset = offsets[i % offsets.length];
		const round = Math.floor(i / offsets.length);
		const jitter = (rng() - 0.5) * 8;
		const shift = round === 0 ? 0 : (round % 2 === 1 ? 1 : -1) * 0.16 * Math.ceil(round / 2);
		const c: Oklch = {
			l: clamp01(b.l + shift + (rng() - 0.5) * 0.08),
			c: Math.max(0.02, b.c * (0.75 + rng() * 0.4)),
			h: wrapHue(b.h + offset + jitter),
		};
		colors.push(oklchToHex(c));
	}
	return colors;
}

function clamp01(v: number) {
	return Math.min(0.97, Math.max(0.15, v));
}

export type Swatch = { id: string; hex: string; locked: boolean };

/**
 * Regenerates unlocked swatches. The base hue comes from the first locked
 * swatch, so locking a colour keeps the rest of the palette built around it.
 */
export function generatePalette({
	swatches,
	harmony,
	rng,
}: {
	swatches: Pick<Swatch, "hex" | "locked">[];
	harmony: Harmony;
	rng: Rng;
}): string[] {
	const count = swatches.length;
	const lockedBase = swatches.find((s) => s.locked)?.hex;
	const mode =
		harmony === "random"
			? (HARMONIES[1 + Math.floor(rng() * (HARMONIES.length - 1))] as Exclude<Harmony, "random">)
			: harmony;
	const base = lockedBase ?? randomColor(rng);
	const fresh = harmonyColors({ base, harmony: mode, count, rng });
	// The base colour is already on screen when it's locked; don't repeat it.
	const pool = lockedBase ? fresh.slice(1) : fresh;
	let next = 0;
	return swatches.map((swatch) =>
		swatch.locked ? swatch.hex : (pool[next++] ?? randomColor(rng)),
	);
}

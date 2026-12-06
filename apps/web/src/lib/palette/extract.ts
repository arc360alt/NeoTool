/** Dominant-colour extraction with k-means in OKLab. */
import { converter, formatHex } from "culori";
import type { Rng } from "./random";

const toOklab = converter("oklab");

type Lab = [number, number, number];

/**
 * Picks `count` representative colours from RGBA pixel data. Transparent
 * pixels are ignored; at most ~4000 pixels are sampled.
 */
export function extractColors({
	data,
	count,
	rng,
	iterations = 12,
}: {
	data: Uint8ClampedArray | Uint8Array;
	count: number;
	rng: Rng;
	iterations?: number;
}): string[] {
	const total = data.length / 4;
	const stride = Math.max(1, Math.floor(total / 4000));
	const points: Lab[] = [];
	for (let i = 0; i < total; i += stride) {
		const o = i * 4;
		if (data[o + 3] < 128) continue;
		const lab = toOklab({ mode: "rgb", r: data[o] / 255, g: data[o + 1] / 255, b: data[o + 2] / 255 });
		points.push([lab.l, lab.a, lab.b]);
	}
	if (points.length === 0) return [];
	const k = Math.min(count, points.length);

	// k-means++ initialisation.
	const centers: Lab[] = [points[Math.floor(rng() * points.length)]];
	while (centers.length < k) {
		const dists = points.map((p) => Math.min(...centers.map((c) => dist2(p, c))));
		const sum = dists.reduce((a, b) => a + b, 0);
		if (sum === 0) break;
		let r = rng() * sum;
		let idx = 0;
		while (r > dists[idx] && idx < dists.length - 1) r -= dists[idx++];
		centers.push(points[idx]);
	}

	const sizes = new Array(centers.length).fill(0);
	for (let iter = 0; iter < iterations; iter++) {
		const sums = centers.map(() => [0, 0, 0]);
		sizes.fill(0);
		for (const p of points) {
			let best = 0;
			let bestD = Number.POSITIVE_INFINITY;
			for (let c = 0; c < centers.length; c++) {
				const d = dist2(p, centers[c]);
				if (d < bestD) {
					bestD = d;
					best = c;
				}
			}
			sums[best][0] += p[0];
			sums[best][1] += p[1];
			sums[best][2] += p[2];
			sizes[best]++;
		}
		for (let c = 0; c < centers.length; c++) {
			if (sizes[c] > 0) {
				centers[c] = [sums[c][0] / sizes[c], sums[c][1] / sizes[c], sums[c][2] / sizes[c]];
			}
		}
	}

	return centers
		.map((c, i) => ({ c, size: sizes[i] }))
		.sort((a, b) => b.size - a.size)
		.map(({ c }) => formatHex({ mode: "oklab", l: c[0], a: c[1], b: c[2] }).toLowerCase());
}

function dist2(a: Lab, b: Lab): number {
	return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}

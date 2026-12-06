/** Colour-vision-deficiency simulation (Machado et al. 2009, full severity). */
import { hexToRgb, linearToSrgb, rgbToHex, srgbToLinear } from "./color";

export const CVD_TYPES = [
	"protanopia",
	"deuteranopia",
	"tritanopia",
	"achromatopsia",
] as const;
export type CvdType = (typeof CVD_TYPES)[number];

export const CVD_LABELS: Record<CvdType, { name: string; note: string }> = {
	protanopia: { name: "Protanopia", note: "No red cones (~1% of men)" },
	deuteranopia: { name: "Deuteranopia", note: "No green cones (~1% of men)" },
	tritanopia: { name: "Tritanopia", note: "No blue cones (rare)" },
	achromatopsia: { name: "Achromatopsia", note: "No colour vision (very rare)" },
};

type Matrix = [number, number, number, number, number, number, number, number, number];

const MATRICES: Record<Exclude<CvdType, "achromatopsia">, Matrix> = {
	protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
	deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
	tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};

export function simulateCvd(hex: string, type: CvdType): string {
	const { r, g, b } = hexToRgb(hex);
	const lr = srgbToLinear(r / 255);
	const lg = srgbToLinear(g / 255);
	const lb = srgbToLinear(b / 255);
	if (type === "achromatopsia") {
		const y = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
		const v = linearToSrgb(y) * 255;
		return rgbToHex({ r: v, g: v, b: v });
	}
	const m = MATRICES[type];
	return rgbToHex({
		r: linearToSrgb(m[0] * lr + m[1] * lg + m[2] * lb) * 255,
		g: linearToSrgb(m[3] * lr + m[4] * lg + m[5] * lb) * 255,
		b: linearToSrgb(m[6] * lr + m[7] * lg + m[8] * lb) * 255,
	});
}

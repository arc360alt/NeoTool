import { normalizeHex } from "@/lib/palette/color";

export const hasEyeDropper = () =>
	typeof window !== "undefined" && typeof EyeDropper !== "undefined";

/** Opens the system eyedropper. Returns null when cancelled or unsupported. */
export async function pickScreenColor(): Promise<string | null> {
	if (typeof EyeDropper === "undefined") return null;
	try {
		const result = await new EyeDropper().open();
		return normalizeHex(result.sRGBHex);
	} catch {
		return null;
	}
}

/**
 * Palettes shared in the URL hash: `#c=0ea5e9-22c55e-f97316&n=Ocean`.
 * The hash is never sent to a server.
 */
import { isHex } from "./color";

export type SharedPalette = { name?: string; colors: string[] };

export function encodePaletteHash({ name, colors }: SharedPalette): string {
	const params = new URLSearchParams();
	params.set("c", colors.map((c) => c.replace("#", "").toLowerCase()).join("-"));
	if (name?.trim()) params.set("n", name.trim());
	return `#${params.toString()}`;
}

export function decodePaletteHash(hash: string): SharedPalette | null {
	const raw = hash.replace(/^#/, "");
	if (!raw) return null;
	const params = new URLSearchParams(raw);
	const c = params.get("c");
	if (!c) return null;
	const colors = c
		.split(/[-,]/)
		.map((part) => `#${part.trim().toLowerCase()}`)
		.filter(isHex);
	if (colors.length === 0) return null;
	const name = params.get("n")?.slice(0, 80) || undefined;
	return { name, colors: colors.slice(0, 20) };
}

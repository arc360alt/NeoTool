"use client";

import { useEffect, useState } from "react";
import type { FontProject } from "@/lib/font/model";

let counter = 0;

/**
 * Builds the project as a TTF and registers it with the browser, debounced.
 * Returns the CSS family name, so previews use real browser shaping.
 */
export function useProjectFont(project: FontProject | null, delay = 350) {
	const [family, setFamily] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!project) return;
		let face: FontFace | null = null;
		let cancelled = false;
		const timer = setTimeout(async () => {
			try {
				const { buildTtf } = await import("@/lib/font/export");
				const bytes = await buildTtf(project);
				if (cancelled) return;
				const name = `NeoToolPreview${++counter}`;
				face = new FontFace(name, bytes.buffer as ArrayBuffer);
				await face.load();
				if (cancelled) return;
				document.fonts.add(face);
				setFamily(name);
				setError(null);
			} catch (err) {
				if (!cancelled) setError((err as Error).message);
			}
		}, delay);
		return () => {
			cancelled = true;
			clearTimeout(timer);
			// Remove the previous face a little later so the preview doesn't flash.
			const old = face;
			if (old) setTimeout(() => document.fonts.delete(old), 1000);
		};
	}, [project, delay]);

	return { family, error };
}

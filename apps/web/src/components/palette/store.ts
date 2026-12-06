"use client";

import { create } from "zustand";
import { nanoid } from "nanoid";
import { generatePalette, type Harmony, type Swatch } from "@/lib/palette/harmony";
import { mulberry32 } from "@/lib/palette/random";

const rng = mulberry32(Date.now() & 0xffffffff);

type PaletteState = {
	id: string | null;
	name: string;
	swatches: Swatch[];
	selectedId: string | null;
	harmony: Harmony;
	past: Swatch[][];
	future: Swatch[][];
	setName: (name: string) => void;
	setHarmony: (harmony: Harmony) => void;
	select: (id: string) => void;
	generate: () => void;
	setColors: (colors: string[], options?: { name?: string; id?: string | null }) => void;
	updateHex: (id: string, hex: string, options?: { commit?: boolean }) => void;
	toggleLock: (id: string) => void;
	add: () => void;
	remove: (id: string) => void;
	move: (from: number, to: number) => void;
	undo: () => void;
	redo: () => void;
};

const toSwatches = (colors: string[]): Swatch[] =>
	colors.map((hex) => ({ id: nanoid(8), hex, locked: false }));

const HISTORY = 50;

export const usePalette = create<PaletteState>((set, get) => {
	/** Records the current swatches so the next change can be undone. */
	const snapshot = () => {
		const { swatches, past } = get();
		set({ past: [...past.slice(-HISTORY + 1), swatches], future: [] });
	};

	const initial = toSwatches(
		generatePalette({
			swatches: Array.from({ length: 5 }, () => ({ hex: "#000000", locked: false })),
			harmony: "random",
			rng,
		}),
	);

	return {
		id: null,
		name: "Untitled palette",
		swatches: initial,
		selectedId: initial[0].id,
		harmony: "random",
		past: [],
		future: [],
		setName: (name) => set({ name }),
		setHarmony: (harmony) => set({ harmony }),
		select: (selectedId) => set({ selectedId }),
		generate: () => {
			snapshot();
			const { swatches, harmony } = get();
			const colors = generatePalette({ swatches, harmony, rng });
			set({ swatches: swatches.map((s, i) => ({ ...s, hex: colors[i] })) });
		},
		setColors: (colors, options) => {
			snapshot();
			const swatches = toSwatches(colors);
			set({
				swatches,
				selectedId: swatches[0]?.id ?? null,
				...(options?.name !== undefined && { name: options.name }),
				...(options?.id !== undefined && { id: options.id }),
			});
		},
		updateHex: (id, hex, options) => {
			if (options?.commit !== false) snapshot();
			set({ swatches: get().swatches.map((s) => (s.id === id ? { ...s, hex } : s)) });
		},
		toggleLock: (id) =>
			set({
				swatches: get().swatches.map((s) => (s.id === id ? { ...s, locked: !s.locked } : s)),
			}),
		add: () => {
			const { swatches } = get();
			if (swatches.length >= 10) return;
			snapshot();
			const colors = generatePalette({
				swatches: [...swatches, { id: "", hex: "#000000", locked: false }],
				harmony: get().harmony,
				rng,
			});
			const added = { id: nanoid(8), hex: colors[colors.length - 1], locked: false };
			set({ swatches: [...swatches, added], selectedId: added.id });
		},
		remove: (id) => {
			const { swatches, selectedId } = get();
			if (swatches.length <= 2) return;
			snapshot();
			const next = swatches.filter((s) => s.id !== id);
			set({ swatches: next, selectedId: selectedId === id ? next[0].id : selectedId });
		},
		move: (from, to) => {
			if (from === to) return;
			snapshot();
			const next = [...get().swatches];
			const [item] = next.splice(from, 1);
			next.splice(to, 0, item);
			set({ swatches: next });
		},
		undo: () => {
			const { past, swatches, future } = get();
			const prev = past[past.length - 1];
			if (!prev) return;
			set({ swatches: prev, past: past.slice(0, -1), future: [swatches, ...future] });
		},
		redo: () => {
			const { past, swatches, future } = get();
			const next = future[0];
			if (!next) return;
			set({ swatches: next, past: [...past, swatches], future: future.slice(1) });
		},
	};
});

export function useSelectedSwatch(): Swatch | undefined {
	return usePalette((s) => s.swatches.find((sw) => sw.id === s.selectedId) ?? s.swatches[0]);
}

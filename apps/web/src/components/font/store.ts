"use client";

import { create } from "zustand";
import type { Contour, FontProject, GlyphData } from "@/lib/font/model";

export type Tool = "select" | "pen" | "insert";

type EditorState = {
	project: FontProject | null;
	glyphId: string | null;
	tool: Tool;
	/** Selected points as "contourIndex:pointIndex". */
	selection: Set<string>;
	/** Contour the pen tool is currently extending. */
	penContour: number | null;
	past: FontProject[];
	future: FontProject[];
	dirty: boolean;
	open: (project: FontProject) => void;
	close: () => void;
	selectGlyph: (id: string) => void;
	setTool: (tool: Tool) => void;
	setSelection: (selection: Set<string>) => void;
	setPenContour: (index: number | null) => void;
	/** Records an undo step. Call once before a group of live edits. */
	checkpoint: () => void;
	updateProject: (patch: Partial<FontProject>, options?: { commit?: boolean }) => void;
	replaceProject: (project: FontProject) => void;
	updateGlyph: (id: string, patch: Partial<GlyphData>, options?: { commit?: boolean }) => void;
	setContours: (id: string, contours: Contour[], options?: { commit?: boolean }) => void;
	addGlyph: (glyph: GlyphData) => void;
	setKern: (key: string, value: number | null, options?: { commit?: boolean }) => void;
	undo: () => void;
	redo: () => void;
	markSaved: () => void;
};

const LIMIT = 100;

export const useEditor = create<EditorState>((set, get) => {
	const checkpoint = () => {
		const { project, past } = get();
		if (!project) return;
		set({ past: [...past.slice(-LIMIT + 1), project], future: [] });
	};
	const apply = (project: FontProject, commit = true) => {
		if (commit) checkpoint();
		set({ project: { ...project, updatedAt: Date.now() }, dirty: true });
	};

	return {
		project: null,
		glyphId: null,
		tool: "select",
		selection: new Set(),
		penContour: null,
		past: [],
		future: [],
		dirty: false,
		open: (project) =>
			set({
				project,
				glyphId: project.glyphs.find((g) => g.unicode === 65)?.id ?? project.glyphs[1]?.id ?? project.glyphs[0]?.id ?? null,
				selection: new Set(),
				penContour: null,
				past: [],
				future: [],
				dirty: false,
			}),
		close: () => set({ project: null, glyphId: null, past: [], future: [] }),
		selectGlyph: (glyphId) => set({ glyphId, selection: new Set(), penContour: null }),
		setTool: (tool) => set({ tool, penContour: null }),
		setSelection: (selection) => set({ selection }),
		setPenContour: (penContour) => set({ penContour }),
		checkpoint,
		updateProject: (patch, options) => {
			const { project } = get();
			if (project) apply({ ...project, ...patch }, options?.commit !== false);
		},
		replaceProject: (project) => apply(project),
		updateGlyph: (id, patch, options) => {
			const { project } = get();
			if (!project) return;
			apply(
				{ ...project, glyphs: project.glyphs.map((g) => (g.id === id ? { ...g, ...patch } : g)) },
				options?.commit !== false,
			);
		},
		setContours: (id, contours, options) => get().updateGlyph(id, { contours }, options),
		addGlyph: (glyph) => {
			const { project } = get();
			if (!project) return;
			apply({ ...project, glyphs: [...project.glyphs, glyph] });
			set({ glyphId: glyph.id, selection: new Set() });
		},
		setKern: (key, value, options) => {
			const { project } = get();
			if (!project) return;
			const kerning = { ...project.kerning };
			if (value === null) delete kerning[key];
			else kerning[key] = value;
			apply({ ...project, kerning }, options?.commit !== false);
		},
		undo: () => {
			const { past, project, future } = get();
			const prev = past[past.length - 1];
			if (!prev || !project) return;
			set({ project: prev, past: past.slice(0, -1), future: [project, ...future], selection: new Set(), dirty: true });
		},
		redo: () => {
			const { past, project, future } = get();
			const next = future[0];
			if (!next || !project) return;
			set({ project: next, past: [...past, project], future: future.slice(1), selection: new Set(), dirty: true });
		},
		markSaved: () => set({ dirty: false }),
	};
});

export function useCurrentGlyph(): GlyphData | undefined {
	return useEditor((s) => s.project?.glyphs.find((g) => g.id === s.glyphId));
}

/** Shared handle for loading a font file into the tester from the editor. */
export const testerBridge: { load: ((file: File) => void) | null } = { load: null };

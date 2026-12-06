"use client";

import { useMemo, useState } from "react";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { glyphNameFor, glyphSvgPath, type FontProject, type GlyphData } from "@/lib/font/model";
import { cn } from "@/utils/ui";
import { useEditor } from "./store";

export function GlyphThumb({ project, glyph, className }: { project: FontProject; glyph: GlyphData; className?: string }) {
	const top = project.ascender;
	const h = project.ascender - project.descender;
	const w = Math.max(glyph.advanceWidth, h * 0.3);
	return (
		<svg viewBox={`0 ${-top} ${w} ${h}`} className={className} aria-hidden preserveAspectRatio="xMidYMid meet">
			<path d={glyphSvgPath(glyph)} transform="scale(1 -1)" className="fill-current" />
		</svg>
	);
}

export function GlyphList({ project }: { project: FontProject }) {
	const glyphId = useEditor((s) => s.glyphId);
	const { selectGlyph, addGlyph } = useEditor.getState();
	const [query, setQuery] = useState("");
	const [limit, setLimit] = useState(300);

	const filtered = useMemo(() => {
		const q = query.trim();
		if (!q) return project.glyphs;
		return project.glyphs.filter(
			(g) => (g.unicode !== null && String.fromCodePoint(g.unicode) === q) || g.name.toLowerCase().includes(q.toLowerCase()),
		);
	}, [project.glyphs, query]);

	const single = [...query.trim()].length === 1 ? query.trim() : null;
	const missing = single && !project.glyphs.some((g) => g.unicode === single.codePointAt(0));

	return (
		<div className="flex flex-col gap-2">
			<Input size="sm" placeholder="Find or add a glyph…" value={query} onChange={(e) => setQuery(e.target.value)} />
			{missing && single && (
				<Button
					size="sm"
					variant="outline"
					onClick={() => {
						addGlyph({
							id: nanoid(8),
							name: glyphNameFor(single),
							unicode: single.codePointAt(0) ?? null,
							advanceWidth: Math.round(project.unitsPerEm * 0.6),
							contours: [],
						});
						toast.success(`Added “${single}”`);
						setQuery("");
					}}
				>
					Add “{single}”
				</Button>
			)}
			<div className="grid max-h-[28rem] grid-cols-6 gap-1 overflow-y-auto pr-1 lg:grid-cols-4">
				{filtered.slice(0, limit).map((g) => (
					<button
						key={g.id}
						type="button"
						title={g.name}
						onClick={() => selectGlyph(g.id)}
						className={cn(
							"flex aspect-square cursor-pointer flex-col items-center justify-between rounded-md border p-1",
							g.id === glyphId ? "border-primary bg-primary/10" : "hover:bg-accent",
						)}
					>
						<GlyphThumb project={project} glyph={g} className={cn("h-3/5 w-full", g.contours.length === 0 && "opacity-30")} />
						<span className="text-muted-foreground w-full truncate text-center text-[10px]">
							{g.unicode !== null && g.unicode > 32 ? String.fromCodePoint(g.unicode) : g.name}
						</span>
					</button>
				))}
			</div>
			{filtered.length > limit && (
				<Button size="sm" variant="ghost" onClick={() => setLimit((l) => l + 300)}>
					Show more ({filtered.length - limit})
				</Button>
			)}
		</div>
	);
}

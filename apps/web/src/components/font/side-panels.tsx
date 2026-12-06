"use client";

import { useState } from "react";
import { Add01Icon, Cancel01Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Field } from "@/components/tool/panel";
import {
	COMMON_KERN_PAIRS,
	contoursToCommands,
	commandsToSvg,
	kernKey,
	scaleProject,
	type FontProject,
	type GlyphData,
} from "@/lib/font/model";
import { useEditor } from "./store";

function NumberField({
	label,
	value,
	onCommit,
	min,
}: {
	label: string;
	value: number;
	onCommit: (value: number) => void;
	min?: number;
}) {
	const [draft, setDraft] = useState<string | null>(null);
	const commit = () => {
		if (draft === null) return;
		const n = Math.round(Number(draft));
		if (Number.isFinite(n) && (min === undefined || n >= min)) onCommit(n);
		setDraft(null);
	};
	return (
		<Field label={label}>
			<Input
				size="sm"
				type="number"
				value={draft ?? String(value)}
				onChange={(e) => setDraft(e.target.value)}
				onBlur={commit}
				onKeyDown={(e) => e.key === "Enter" && commit()}
			/>
		</Field>
	);
}

export function GlyphPanel({ glyph }: { glyph: GlyphData }) {
	const { updateGlyph } = useEditor.getState();
	const [name, setName] = useState<string | null>(null);
	return (
		<div className="grid grid-cols-2 gap-3">
			<Field label="Name">
				<Input
					size="sm"
					value={name ?? glyph.name}
					disabled={glyph.name === ".notdef"}
					onChange={(e) => setName(e.target.value)}
					onBlur={() => {
						if (name && /^[A-Za-z0-9._]+$/.test(name)) updateGlyph(glyph.id, { name });
						setName(null);
					}}
				/>
			</Field>
			<Field label="Unicode">
				<Input size="sm" disabled value={glyph.unicode === null ? "–" : `U+${glyph.unicode.toString(16).toUpperCase().padStart(4, "0")}`} />
			</Field>
			<NumberField label="Advance width" value={glyph.advanceWidth} min={0} onCommit={(advanceWidth) => updateGlyph(glyph.id, { advanceWidth })} />
			<Field label="Points">
				<Input size="sm" disabled value={`${glyph.contours.reduce((n, c) => n + c.length, 0)} in ${glyph.contours.length} contour${glyph.contours.length === 1 ? "" : "s"}`} />
			</Field>
		</div>
	);
}

export function MetricsPanel({ project }: { project: FontProject }) {
	const { updateProject, replaceProject } = useEditor.getState();
	const [upm, setUpm] = useState<string | null>(null);
	return (
		<div className="grid grid-cols-2 gap-3">
			<Field label="Family name" className="col-span-2">
				<Input size="sm" value={project.familyName} onChange={(e) => updateProject({ familyName: e.target.value }, { commit: false })} />
			</Field>
			<Field label="Style">
				<Input size="sm" value={project.styleName} onChange={(e) => updateProject({ styleName: e.target.value }, { commit: false })} />
			</Field>
			<Field label="Units per em" hint="Changing it scales every outline.">
				<Input
					size="sm"
					type="number"
					value={upm ?? String(project.unitsPerEm)}
					onChange={(e) => setUpm(e.target.value)}
					onBlur={() => {
						const n = Math.round(Number(upm));
						if (upm !== null && n >= 16 && n <= 16384 && n !== project.unitsPerEm) replaceProject(scaleProject(project, n));
						setUpm(null);
					}}
				/>
			</Field>
			<NumberField label="Ascender" value={project.ascender} onCommit={(ascender) => updateProject({ ascender })} />
			<NumberField label="Descender" value={project.descender} onCommit={(descender) => updateProject({ descender: Math.min(0, descender) })} />
			<NumberField label="Cap height" value={project.capHeight} onCommit={(capHeight) => updateProject({ capHeight })} />
			<NumberField label="x-height" value={project.xHeight} onCommit={(xHeight) => updateProject({ xHeight })} />
		</div>
	);
}

/** Draws a kerning pair from the project's outlines. */
function PairPreview({ project, left, right, value }: { project: FontProject; left?: GlyphData; right?: GlyphData; value: number }) {
	if (!left || !right) return <span className="text-muted-foreground text-xs">missing glyph</span>;
	const h = project.ascender - project.descender;
	const w = left.advanceWidth + value + right.advanceWidth;
	const path = (g: GlyphData) => commandsToSvg(contoursToCommands(g.contours));
	return (
		<svg viewBox={`0 ${-project.ascender} ${Math.max(w, 1)} ${h}`} className="h-10 w-20 shrink-0" aria-hidden>
			<g transform="scale(1 -1)" className="fill-foreground">
				<path d={path(left)} />
				<path d={path(right)} transform={`translate(${left.advanceWidth + value} 0)`} />
			</g>
		</svg>
	);
}

export function KerningPanel({ project }: { project: FontProject }) {
	const { setKern, checkpoint } = useEditor.getState();
	const [pair, setPair] = useState("");
	const byName = new Map(project.glyphs.map((g) => [g.name, g]));
	const byChar = (ch: string) => project.glyphs.find((g) => g.unicode === ch.codePointAt(0));
	const entries = Object.entries(project.kerning).sort(([a], [b]) => a.localeCompare(b));
	const range = Math.round(project.unitsPerEm * 0.3);

	const addPair = (text: string) => {
		const chars = [...text];
		const l = chars[0] && byChar(chars[0]);
		const r = chars[1] && byChar(chars[1]);
		if (!l || !r) return false;
		const k = kernKey(l.name, r.name);
		if (!(k in project.kerning)) setKern(k, 0);
		return true;
	};

	return (
		<div className="flex flex-col gap-3">
			<div className="flex gap-2">
				<Input size="sm" placeholder="Pair, e.g. AV" maxLength={2} value={pair} onChange={(e) => setPair(e.target.value)} />
				<Button size="sm" variant="outline" onClick={() => addPair(pair) && setPair("")} disabled={[...pair].length !== 2}>
					<HugeiconsIcon icon={Add01Icon} />
					Add
				</Button>
			</div>
			<Button
				size="sm"
				variant="ghost"
				onClick={() => {
					checkpoint();
					const kerning = { ...project.kerning };
					for (const p of COMMON_KERN_PAIRS) {
						const [a, b] = [...p];
						const l = byChar(a);
						const r = byChar(b);
						if (l && r && l.contours.length && r.contours.length) kerning[kernKey(l.name, r.name)] ??= 0;
					}
					useEditor.getState().updateProject({ kerning }, { commit: false });
				}}
			>
				Add common pairs for drawn glyphs
			</Button>
			{entries.length === 0 && <p className="text-muted-foreground text-sm">No kerning pairs yet.</p>}
			<ul className="flex max-h-80 flex-col gap-2 overflow-y-auto pr-1">
				{entries.map(([k, value]) => {
					const [ln, rn] = k.split("|");
					return (
						<li key={k} className="flex items-center gap-2">
							<PairPreview project={project} left={byName.get(ln)} right={byName.get(rn)} value={value} />
							<div className="flex min-w-0 flex-1 flex-col gap-1">
								<span className="text-muted-foreground truncate text-xs">
									{ln} + {rn}: <span className="text-foreground tabular-nums">{value}</span>
								</span>
								<Slider
									min={-range}
									max={Math.round(range / 3)}
									step={1}
									value={[value]}
									onPointerDown={checkpoint}
									onValueChange={([v]) => setKern(k, v, { commit: false })}
									aria-label={`Kerning ${ln} ${rn}`}
								/>
							</div>
							<Button variant="ghost" size="icon" aria-label="Remove pair" onClick={() => setKern(k, null)}>
								<HugeiconsIcon icon={Cancel01Icon} />
							</Button>
						</li>
					);
				})}
			</ul>
			{entries.length > 0 && (
				<Button size="sm" variant="ghost" onClick={() => useEditor.getState().updateProject({ kerning: {} })}>
					<HugeiconsIcon icon={Delete02Icon} />
					Clear all pairs
				</Button>
			)}
		</div>
	);
}

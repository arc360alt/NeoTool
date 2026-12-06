"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
	ArrowLeft01Icon,
	Delete02Icon,
	Download01Icon,
	PenTool03Icon,
	Redo02Icon,
	Undo02Icon,
	ArrowReloadHorizontalIcon,
	Add01Icon,
	TextIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Panel } from "@/components/tool/panel";
import { downloadBlob } from "@/lib/files";
import { putRecent } from "@/lib/storage";
import type { FontProject } from "@/lib/font/model";
import { cn } from "@/utils/ui";
import { useCurrentGlyph, useEditor, type Tool } from "./store";
import { GlyphCanvas } from "./glyph-canvas";
import { GlyphList } from "./glyph-list";
import { GlyphPanel, KerningPanel, MetricsPanel } from "./side-panels";
import { useProjectFont } from "./use-project-font";

const TOOLS: { id: Tool; label: string; key: string; hint: string }[] = [
	{ id: "select", label: "Select", key: "V", hint: "Click or shift-click points, drag to move. Double-click toggles on/off-curve." },
	{ id: "pen", label: "Pen", key: "P", hint: "Click to add on-curve points, shift-click for off-curve. Click the first point or press Enter to finish." },
	{ id: "insert", label: "Insert", key: "I", hint: "Click near the outline to insert a point." },
];

export async function saveProject(project: FontProject) {
	await putRecent<FontProject>({
		id: project.id,
		tool: "font",
		name: `${project.familyName} ${project.styleName}`.trim(),
		createdAt: project.updatedAt,
		updatedAt: Date.now(),
		data: project,
	});
}

export function FontEditor({ onExit, onTest }: { onExit: () => void; onTest: (file: File) => void }) {
	const project = useEditor((s) => s.project);
	const glyph = useCurrentGlyph();
	const tool = useEditor((s) => s.tool);
	const selection = useEditor((s) => s.selection);
	const canUndo = useEditor((s) => s.past.length > 0);
	const canRedo = useEditor((s) => s.future.length > 0);
	const { setTool, undo, redo, setContours, setSelection } = useEditor.getState();
	const { family, error } = useProjectFont(project);
	const [preview, setPreview] = useState("The quick brown fox jumps over the lazy dog. 0123456789");
	const [size, setSize] = useState(48);
	const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
	const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

	// Autosave to IndexedDB a moment after edits stop.
	useEffect(() => {
		if (!project || !useEditor.getState().dirty) return;
		if (saveTimer.current) clearTimeout(saveTimer.current);
		saveTimer.current = setTimeout(async () => {
			setSaving("saving");
			try {
				await saveProject(project);
				useEditor.getState().markSaved();
				setSaving("saved");
			} catch {
				setSaving("idle");
				toast.error("Couldn't save the project in this browser");
			}
		}, 800);
		return () => {
			if (saveTimer.current) clearTimeout(saveTimer.current);
		};
	}, [project]);

	if (!project) return null;

	const exportFont = async (format: "otf" | "ttf" | "woff") => {
		try {
			const { buildFont, FONT_MIME } = await import("@/lib/font/export");
			const bytes = await buildFont(project, format);
			const base = `${project.familyName}-${project.styleName}`.replace(/[^\w-]+/g, "");
			downloadBlob(new Blob([bytes as BlobPart], { type: FONT_MIME[format] }), `${base || "font"}.${format}`);
		} catch (err) {
			toast.error("Export failed", { description: (err as Error).message });
		}
	};

	const testInTester = async () => {
		const { buildFont } = await import("@/lib/font/export");
		const bytes = await buildFont(project, "otf");
		onTest(new File([bytes as BlobPart], `${project.familyName || "font"}.otf`, { type: "font/otf" }));
	};

	const reverseContours = () => {
		if (!glyph) return;
		const chosen = new Set([...selection].map((k) => Number(k.split(":")[0])));
		setContours(
			glyph.id,
			glyph.contours.map((c, ci) => (chosen.size === 0 || chosen.has(ci) ? [...c].reverse() : c)),
		);
		setSelection(new Set());
	};

	const deleteContours = () => {
		if (!glyph) return;
		const chosen = new Set([...selection].map((k) => Number(k.split(":")[0])));
		if (chosen.size === 0) return;
		setContours(glyph.id, glyph.contours.filter((_, ci) => !chosen.has(ci)));
		setSelection(new Set());
	};

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center gap-2">
				<Button variant="ghost" size="sm" onClick={onExit}>
					<HugeiconsIcon icon={ArrowLeft01Icon} />
					Projects
				</Button>
				<span className="font-semibold">{project.familyName}</span>
				<span className="text-muted-foreground text-xs">
					{saving === "saving" ? "Saving…" : saving === "saved" ? "Saved in this browser" : ""}
				</span>
				<div className="ml-auto flex flex-wrap gap-2">
					<Button variant="outline" onClick={testInTester}>
						<HugeiconsIcon icon={TextIcon} />
						Open in tester
					</Button>
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button>
								<HugeiconsIcon icon={Download01Icon} />
								Export
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end">
							<DropdownMenuItem onClick={() => void exportFont("otf")}>OpenType (.otf)</DropdownMenuItem>
							<DropdownMenuItem onClick={() => void exportFont("ttf")}>TrueType (.ttf)</DropdownMenuItem>
							<DropdownMenuItem onClick={() => void exportFont("woff")}>Web font (.woff)</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				</div>
			</div>

			<div className="grid gap-4 lg:grid-cols-[220px_1fr_300px]">
				<Panel title="Glyphs" className="order-2 lg:order-1" contentClassName="p-3">
					<GlyphList project={project} />
				</Panel>

				<div className="order-1 flex flex-col gap-3 lg:order-2">
					<div className="flex flex-wrap items-center gap-1">
						{TOOLS.map((t) => (
							<Button key={t.id} size="sm" variant={tool === t.id ? "secondary" : "ghost"} title={`${t.label} (${t.key})`} onClick={() => setTool(t.id)}>
								{t.id === "pen" && <HugeiconsIcon icon={PenTool03Icon} />}
								{t.id === "insert" && <HugeiconsIcon icon={Add01Icon} />}
								{t.label}
							</Button>
						))}
						<span className="bg-border mx-1 h-5 w-px" />
						<Button size="icon" variant="ghost" aria-label="Undo" disabled={!canUndo} onClick={undo}>
							<HugeiconsIcon icon={Undo02Icon} />
						</Button>
						<Button size="icon" variant="ghost" aria-label="Redo" disabled={!canRedo} onClick={redo}>
							<HugeiconsIcon icon={Redo02Icon} />
						</Button>
						<span className="bg-border mx-1 h-5 w-px" />
						<Button
							size="sm"
							variant="ghost"
							disabled={selection.size === 0}
							title="Toggle on/off-curve (C)"
							onClick={() =>
								glyph &&
								setContours(
									glyph.id,
									glyph.contours.map((c, ci) => c.map((p, pi) => (selection.has(`${ci}:${pi}`) ? { ...p, on: !p.on } : p))),
								)
							}
						>
							On/off curve
						</Button>
						<Button size="sm" variant="ghost" title="Reverse direction (fixes holes that fill in)" onClick={reverseContours}>
							<HugeiconsIcon icon={ArrowReloadHorizontalIcon} />
							Reverse
						</Button>
						<Button size="sm" variant="ghost" disabled={selection.size === 0} onClick={deleteContours}>
							<HugeiconsIcon icon={Delete02Icon} />
							Contour
						</Button>
					</div>
					{glyph ? (
						<GlyphCanvas project={project} glyph={glyph} />
					) : (
						<div className="text-muted-foreground flex aspect-square items-center justify-center rounded-lg border">Pick a glyph</div>
					)}
					<p className="text-muted-foreground text-xs">
						{TOOLS.find((t) => t.id === tool)?.hint} Arrows nudge (shift ×10), Delete removes points,
						Ctrl/⌘+wheel zooms, drag the pink line to set the advance width.
					</p>
				</div>

				<div className="order-3 flex flex-col gap-4">
					<Tabs defaultValue="glyph" className="flex flex-col gap-3">
						<TabsList>
							<TabsTrigger value="glyph">Glyph</TabsTrigger>
							<TabsTrigger value="metrics">Font</TabsTrigger>
							<TabsTrigger value="kerning">Kerning</TabsTrigger>
						</TabsList>
						<Panel contentClassName="p-3">
							<TabsContent value="glyph" className="mt-0">
								{glyph && <GlyphPanel key={glyph.id} glyph={glyph} />}
							</TabsContent>
							<TabsContent value="metrics" className="mt-0">
								<MetricsPanel project={project} />
							</TabsContent>
							<TabsContent value="kerning" className="mt-0">
								<KerningPanel project={project} />
							</TabsContent>
						</Panel>
					</Tabs>
				</div>
			</div>

			<Panel
				title="Preview"
				actions={
					<div className="flex w-40 items-center gap-2">
						<span className="text-muted-foreground text-xs tabular-nums">{size}px</span>
						<Slider min={12} max={160} step={1} value={[size]} onValueChange={([v]) => setSize(v)} aria-label="Preview size" />
					</div>
				}
			>
				<Input value={preview} onChange={(e) => setPreview(e.target.value)} aria-label="Preview text" />
				{error ? (
					<p className="text-destructive text-sm">The font couldn't be built: {error}</p>
				) : (
					<p
						className={cn("leading-tight break-words", !family && "opacity-40")}
						style={{ fontFamily: family ? `"${family}", "Adobe NotDef"` : undefined, fontSize: size, fontKerning: "normal" }}
					>
						{preview}
					</p>
				)}
				<p className="text-muted-foreground text-xs">
					This preview uses the exported TrueType file, rendered by your
					browser. Undrawn glyphs show as blank.
				</p>
			</Panel>
		</div>
	);
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import {
	Add01Icon,
	ColorPickerIcon,
	FloppyDiskIcon,
	Image01Icon,
	Link01Icon,
	Redo02Icon,
	ShuffleIcon,
	Undo02Icon,
	Upload01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Panel } from "@/components/tool/panel";
import { RecentItems } from "@/components/tool/recent-items";
import { useRecent } from "@/hooks/use-recent";
import { pickFiles } from "@/lib/files";
import { putRecent } from "@/lib/storage";
import { HARMONIES, HARMONY_LABELS, type Harmony } from "@/lib/palette/harmony";
import { parseAse } from "@/lib/palette/export";
import { decodePaletteHash, encodePaletteHash } from "@/lib/palette/share";
import { useOverlayStore } from "@/lib/overlay-store";
import { usePalette } from "./store";
import { SwatchStrip } from "./swatch-strip";
import { SwatchEditor } from "./swatch-editor";
import { ShadesPanel } from "./shades-panel";
import { ContrastPanel } from "./contrast-panel";
import { GradientPanel } from "./gradient-panel";
import { CvdPanel } from "./cvd-panel";
import { ExportMenu } from "./export-menu";
import { ImagePickerDialog } from "./image-picker";
import { copyText } from "./copy";
import { hasEyeDropper, pickScreenColor } from "./eyedropper";

type SavedPalette = { colors: string[] };

export function PaletteTool() {
	const name = usePalette((s) => s.name);
	const harmony = usePalette((s) => s.harmony);
	const swatches = usePalette((s) => s.swatches);
	const canUndo = usePalette((s) => s.past.length > 0);
	const canRedo = usePalette((s) => s.future.length > 0);
	const { generate, setHarmony, setName, add, undo, redo, setColors } = usePalette.getState();
	const library = useRecent<SavedPalette>("palette");
	const [imageFile, setImageFile] = useState<File | null>(null);
	const [eyeDropper, setEyeDropper] = useState(false);
	const hashReady = useRef(false);

	// Load a shared palette from the URL hash once, then keep the hash in sync.
	useEffect(() => {
		setEyeDropper(hasEyeDropper());
		const shared = decodePaletteHash(window.location.hash);
		if (shared) setColors(shared.colors, { name: shared.name ?? "Shared palette", id: null });
		hashReady.current = true;
	}, [setColors]);

	useEffect(() => {
		if (!hashReady.current) return;
		const hash = encodePaletteHash({ name, colors: swatches.map((s) => s.hex) });
		window.history.replaceState(null, "", hash);
	}, [name, swatches]);

	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement | null;
			if (target?.closest("input, textarea, select, [contenteditable=true], [role=dialog], [role=menu]")) return;
			if (useOverlayStore.getState().overlayDepth > 0) return;
			if (event.code === "Space" && !event.repeat) {
				event.preventDefault();
				generate();
			} else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
				event.preventDefault();
				if (event.shiftKey) redo();
				else undo();
			} else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
				event.preventDefault();
				redo();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [generate, undo, redo]);

	const save = useCallback(async () => {
		const state = usePalette.getState();
		const id = state.id ?? nanoid();
		const now = Date.now();
		const existing = library.items.find((item) => item.id === id);
		await putRecent<SavedPalette>({
			id,
			tool: "palette",
			name: state.name || "Untitled palette",
			createdAt: existing?.createdAt ?? now,
			updatedAt: now,
			data: { colors: state.swatches.map((s) => s.hex) },
		});
		usePalette.setState({ id });
		await library.refresh();
		toast.success("Palette saved to your library");
	}, [library]);

	const importAse = async () => {
		const [file] = await pickFiles({ accept: ".ase" });
		if (!file) return;
		try {
			const parsed = parseAse(new Uint8Array(await file.arrayBuffer()));
			if (parsed.colors.length < 2) throw new Error("No RGB colours found");
			setColors(parsed.colors.slice(0, 10), { name: parsed.name ?? file.name.replace(/\.ase$/i, ""), id: null });
		} catch (error) {
			toast.error("Couldn't read that swatch file", { description: (error as Error).message });
		}
	};

	return (
		<div className="flex flex-col gap-6">
			<div className="flex flex-wrap items-center gap-2">
				<Input
					aria-label="Palette name"
					value={name}
					onChange={(event) => setName(event.target.value)}
					className="w-full font-medium sm:w-56"
				/>
				<Select value={harmony} onValueChange={(value) => setHarmony(value as Harmony)}>
					<SelectTrigger className="h-9 w-48" aria-label="Harmony">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{HARMONIES.map((h) => (
							<SelectItem key={h} value={h}>
								{HARMONY_LABELS[h]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Button onClick={generate}>
					<HugeiconsIcon icon={ShuffleIcon} />
					Generate
					<kbd className="bg-background/20 ml-1 rounded px-1 text-[10px]">Space</kbd>
				</Button>
				<div className="flex items-center">
					<Button variant="ghost" size="icon" className="size-9" aria-label="Undo" disabled={!canUndo} onClick={undo}>
						<HugeiconsIcon icon={Undo02Icon} />
					</Button>
					<Button variant="ghost" size="icon" className="size-9" aria-label="Redo" disabled={!canRedo} onClick={redo}>
						<HugeiconsIcon icon={Redo02Icon} />
					</Button>
				</div>
				<div className="ml-auto flex flex-wrap items-center gap-2">
					<Button variant="outline" onClick={add} disabled={swatches.length >= 10}>
						<HugeiconsIcon icon={Add01Icon} />
						Add
					</Button>
					<Button
						variant="outline"
						onClick={async () => {
							const [file] = await pickFiles({ accept: "image/*" });
							if (file) setImageFile(file);
						}}
					>
						<HugeiconsIcon icon={Image01Icon} />
						From image
					</Button>
					{eyeDropper && (
						<Button
							variant="outline"
							size="icon"
							className="size-9"
							aria-label="Pick a colour from the screen"
							title="Pick from screen into the selected swatch"
							onClick={async () => {
								const hex = await pickScreenColor();
								const { selectedId, updateHex } = usePalette.getState();
								if (hex && selectedId) updateHex(selectedId, hex);
							}}
						>
							<HugeiconsIcon icon={ColorPickerIcon} />
						</Button>
					)}
					<Button
						variant="outline"
						onClick={() => copyText(window.location.href, "Share link copied")}
					>
						<HugeiconsIcon icon={Link01Icon} />
						Share
					</Button>
					<Button variant="outline" onClick={save}>
						<HugeiconsIcon icon={FloppyDiskIcon} />
						Save
					</Button>
					<ExportMenu />
				</div>
			</div>

			<SwatchStrip />
			<p className="text-muted-foreground -mt-3 text-xs">
				Press Space to generate. Lock colours to keep them, drag swatches to
				reorder, and click one to edit it below.
			</p>

			<Tabs defaultValue="edit" className="flex flex-col gap-4">
				<TabsList className="flex-wrap">
					<TabsTrigger value="edit">Edit</TabsTrigger>
					<TabsTrigger value="shades">Tints &amp; shades</TabsTrigger>
					<TabsTrigger value="contrast">Contrast</TabsTrigger>
					<TabsTrigger value="gradient">Gradient</TabsTrigger>
					<TabsTrigger value="cvd">Colour blindness</TabsTrigger>
					<TabsTrigger value="library">Library ({library.items.length})</TabsTrigger>
				</TabsList>
				<Panel>
					<TabsContent value="edit" className="mt-0">
						<SwatchEditor />
					</TabsContent>
					<TabsContent value="shades" className="mt-0">
						<ShadesPanel />
					</TabsContent>
					<TabsContent value="contrast" className="mt-0">
						<ContrastPanel />
					</TabsContent>
					<TabsContent value="gradient" className="mt-0">
						<GradientPanel />
					</TabsContent>
					<TabsContent value="cvd" className="mt-0">
						<CvdPanel />
					</TabsContent>
					<TabsContent value="library" className="mt-0 flex flex-col gap-4">
						<div className="flex justify-end">
							<Button variant="outline" size="sm" onClick={importAse}>
								<HugeiconsIcon icon={Upload01Icon} />
								Import .ase
							</Button>
						</div>
						<RecentItems
							items={library.items}
							empty="Saved palettes appear here. They stay in this browser."
							onOpen={(item) => setColors(item.data.colors, { name: item.name, id: item.id })}
							onDelete={(item) => void library.remove(item.id)}
							renderThumb={(item) => (
								<div className="flex size-full">
									{item.data.colors.map((hex, i) => (
										// biome-ignore lint/suspicious/noArrayIndexKey: colours can repeat
										<div key={i} className="flex-1" style={{ background: hex }} />
									))}
								</div>
							)}
							meta={(item) => `${item.data.colors.length} colours · ${new Date(item.updatedAt).toLocaleDateString()}`}
						/>
					</TabsContent>
				</Panel>
			</Tabs>

			<ImagePickerDialog file={imageFile} onClose={() => setImageFile(null)} />
		</div>
	);
}

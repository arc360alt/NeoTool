"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Add01Icon, TextFontIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Field, Panel } from "@/components/tool/panel";
import { RecentItems } from "@/components/tool/recent-items";
import { Spinner } from "@/components/ui/spinner";
import { useRecent } from "@/hooks/use-recent";
import { pickFiles } from "@/lib/files";
import { blankProject, TEMPLATE_CHARS, type FontProject } from "@/lib/font/model";
import { cn } from "@/utils/ui";
import { FontEditor, saveProject } from "./editor";
import { FONT_ACCEPT, FontTester, loadFontFile, type LoadedFont } from "./tester";
import { GlyphThumb } from "./glyph-list";
import { useEditor } from "./store";

type View = "tester" | "editor";

export function FontTool() {
	const [view, setView] = useState<View>("tester");
	const [fonts, setFonts] = useState<LoadedFont[]>([]);
	const project = useEditor((s) => s.project);
	const projects = useRecent<FontProject>("font");
	const [newOpen, setNewOpen] = useState(false);
	const [busy, setBusy] = useState(false);

	const openProject = async (p: FontProject) => {
		useEditor.getState().open(p);
		await saveProject(p);
		await projects.refresh();
		setView("editor");
	};

	const editFont = async (font: LoadedFont) => {
		setBusy(true);
		try {
			const { projectFromFont } = await import("@/lib/font/import");
			const p = projectFromFont(font.font);
			if (p.glyphs.length >= 1500) toast.message("Large font", { description: "Only the first 1,500 mapped glyphs were opened for editing." });
			await openProject(p);
		} catch (error) {
			toast.error("Couldn't open this font for editing", { description: (error as Error).message });
		} finally {
			setBusy(false);
		}
	};

	const testFile = async (file: File) => {
		try {
			const loaded = await loadFontFile(file);
			setFonts((list) => [...list, loaded]);
			setView("tester");
		} catch (error) {
			toast.error("Couldn't load the font", { description: (error as Error).message });
		}
	};

	return (
		<Tabs value={view} onValueChange={(v) => setView(v as View)} className="flex flex-col gap-4">
			<TabsList>
				<TabsTrigger value="tester">Tester</TabsTrigger>
				<TabsTrigger value="editor">Editor</TabsTrigger>
			</TabsList>

			<TabsContent value="tester" className="mt-0">
				{busy && (
					<div className="text-muted-foreground mb-3 flex items-center gap-2 text-sm">
						<Spinner /> Opening for editing…
					</div>
				)}
				<FontTester fonts={fonts} setFonts={(update) => setFonts(update)} onEdit={(f) => void editFont(f)} />
			</TabsContent>

			<TabsContent value="editor" className="mt-0">
				{project ? (
					<FontEditor onExit={() => { useEditor.getState().close(); void projects.refresh(); }} onTest={(file) => void testFile(file)} />
				) : (
					<div className="flex flex-col gap-4">
						<div className="flex flex-wrap gap-2">
							<Button onClick={() => setNewOpen(true)}>
								<HugeiconsIcon icon={Add01Icon} />
								New font
							</Button>
							<Button
								variant="outline"
								onClick={async () => {
									const files = await pickFiles({ accept: FONT_ACCEPT });
									if (!files[0]) return;
									setBusy(true);
									try {
										const loaded = await loadFontFile(files[0]);
										setFonts((list) => [...list, loaded]);
										await editFont(loaded);
									} catch (error) {
										toast.error("Couldn't open the font", { description: (error as Error).message });
									} finally {
										setBusy(false);
									}
								}}
							>
								Open a font file
							</Button>
						</div>
						<Panel title="Your font projects">
							<RecentItems
								items={projects.items}
								empty="Font projects you create or open are saved in this browser."
								onOpen={(item) => {
									useEditor.getState().open(item.data);
									setView("editor");
								}}
								onDelete={(item) => void projects.remove(item.id)}
								renderThumb={(item) => {
									const a = item.data.glyphs.find((g) => g.unicode === 65 || g.unicode === 97);
									return a && a.contours.length ? (
										<GlyphThumb project={item.data} glyph={a} className="h-3/4 w-full" />
									) : (
										<HugeiconsIcon icon={TextFontIcon} className="text-muted-foreground size-6" />
									);
								}}
								meta={(item) => `${item.data.glyphs.length} glyphs · ${new Date(item.updatedAt).toLocaleDateString()}`}
							/>
						</Panel>
					</div>
				)}
			</TabsContent>

			<NewFontDialog
				open={newOpen}
				onClose={() => setNewOpen(false)}
				onCreate={async (p) => {
					setNewOpen(false);
					await openProject(p);
				}}
			/>
		</Tabs>
	);
}

function NewFontDialog({
	open,
	onClose,
	onCreate,
}: {
	open: boolean;
	onClose: () => void;
	onCreate: (project: FontProject) => void;
}) {
	const [name, setName] = useState("My Font");
	const [upm, setUpm] = useState(1000);
	const [start, setStart] = useState<"blank" | "sample">("sample");
	const [busy, setBusy] = useState(false);

	const create = async () => {
		setBusy(true);
		try {
			if (start === "blank") {
				onCreate(blankProject({ familyName: name.trim() || "My Font", unitsPerEm: upm }));
				return;
			}
			const [{ parse }, { projectFromFont }, { scaleProject }] = await Promise.all([
				import("opentype.js"),
				import("@/lib/font/import"),
				import("@/lib/font/model"),
			]);
			const bytes = await (await fetch("/fonts/NotoSans-Regular.ttf")).arrayBuffer();
			let p = projectFromFont(parse(bytes), { chars: TEMPLATE_CHARS });
			if (p.unitsPerEm !== upm) p = scaleProject(p, upm);
			onCreate({ ...p, familyName: name.trim() || "My Font", styleName: "Regular", kerning: {} });
		} catch (error) {
			toast.error("Couldn't create the font", { description: (error as Error).message });
		} finally {
			setBusy(false);
		}
	};

	return (
		<Dialog open={open} onOpenChange={(o) => !o && onClose()}>
			<DialogContent className="max-w-md">
				<DialogHeader>
					<DialogTitle>New font</DialogTitle>
					<DialogDescription>
						Starts with A–Z, a–z, 0–9 and basic punctuation.
					</DialogDescription>
				</DialogHeader>
				<DialogBody className="flex flex-col gap-4">
					<Field label="Family name">
						<Input value={name} onChange={(e) => setName(e.target.value)} />
					</Field>
					<Field label="Units per em">
						<div className="flex gap-1">
							{[1000, 1024, 2048].map((n) => (
								<Button key={n} size="sm" variant={upm === n ? "secondary" : "ghost"} onClick={() => setUpm(n)}>
									{n}
								</Button>
							))}
						</div>
					</Field>
					<Field label="Start from">
						<div className="grid grid-cols-2 gap-2">
							{([
								["sample", "Sample outlines", "Noto Sans shapes to modify"],
								["blank", "Blank glyphs", "Draw every glyph yourself"],
							] as const).map(([id, title, note]) => (
								<button
									key={id}
									type="button"
									onClick={() => setStart(id)}
									className={cn("flex cursor-pointer flex-col rounded-lg border p-3 text-left", start === id ? "border-primary bg-primary/5" : "hover:bg-accent")}
								>
									<span className="text-sm font-medium">{title}</span>
									<span className="text-muted-foreground text-xs">{note}</span>
								</button>
							))}
						</div>
					</Field>
				</DialogBody>
				<DialogFooter>
					<Button variant="ghost" onClick={onClose}>
						Cancel
					</Button>
					<Button onClick={create} disabled={busy}>
						{busy && <Spinner />}
						Create
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

"use client";

import { useCallback, useEffect, useState } from "react";
import type * as OpenType from "opentype.js";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import { Cancel01Icon, Edit02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropZone } from "@/components/tool/drop-zone";
import { Panel } from "@/components/tool/panel";
import { formatBytes } from "@/lib/files";
import { cn } from "@/utils/ui";

export type LoadedFont = {
	id: string;
	name: string;
	fileName: string;
	family: string;
	size: number;
	font: OpenType.Font;
	features: string[];
	face: FontFace;
};

const WATERFALL = [12, 14, 16, 20, 24, 32, 40, 48, 64, 80, 96];
/** Features browsers apply by default; the rest start off. */
const DEFAULT_ON = new Set(["liga", "kern", "calt", "clig", "ccmp", "locl", "mark", "mkmk", "rlig", "rclt"]);
const FEATURE_NAMES: Record<string, string> = {
	liga: "Standard ligatures", dlig: "Discretionary ligatures", kern: "Kerning", calt: "Contextual alternates",
	smcp: "Small caps", c2sc: "Caps to small caps", onum: "Oldstyle figures", lnum: "Lining figures",
	tnum: "Tabular figures", pnum: "Proportional figures", frac: "Fractions", sups: "Superscript",
	subs: "Subscript", zero: "Slashed zero", case: "Case-sensitive forms", swsh: "Swashes", salt: "Stylistic alternates",
	ordn: "Ordinals", sinf: "Scientific inferiors", hist: "Historical forms",
};

export const FONT_ACCEPT = ".ttf,.otf,.woff,font/ttf,font/otf,font/woff";

function displayName(font: OpenType.Font, fallback: string) {
	const names = font.names as unknown as Record<string, { en?: string }> & { windows?: Record<string, { en?: string }> };
	const get = (k: string) => names[k]?.en ?? names.windows?.[k]?.en;
	const family = get("fullName") ?? [get("fontFamily"), get("fontSubfamily")].filter(Boolean).join(" ");
	return family || fallback;
}

function featureTags(font: OpenType.Font): string[] {
	const tables = font.tables as Record<string, { features?: { tag: string }[] } | undefined>;
	const tags = new Set<string>();
	for (const t of [tables.gsub, tables.gpos]) for (const f of t?.features ?? []) tags.add(f.tag);
	if (Object.keys((font as unknown as { kerningPairs?: object }).kerningPairs ?? {}).length) tags.add("kern");
	return [...tags].sort();
}

export async function loadFontFile(file: File): Promise<LoadedFont> {
	const bytes = await file.arrayBuffer();
	const { parse } = await import("opentype.js");
	const font = parse(bytes);
	const family = `NeoToolTest-${nanoid(6)}`;
	const face = new FontFace(family, bytes);
	await face.load();
	document.fonts.add(face);
	return {
		id: nanoid(),
		name: displayName(font, file.name),
		fileName: file.name,
		family,
		size: file.size,
		font,
		features: featureTags(font),
		face,
	};
}

export function FontTester({
	fonts,
	setFonts,
	onEdit,
}: {
	fonts: LoadedFont[];
	setFonts: (update: (fonts: LoadedFont[]) => LoadedFont[]) => void;
	onEdit: (font: LoadedFont) => void;
}) {
	const [text, setText] = useState("Sphinx of black quartz, judge my vow.");
	const [size, setSize] = useState(40);
	const [features, setFeatures] = useState<Record<string, boolean>>({});
	const [activeId, setActiveId] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);
	const active = fonts.find((f) => f.id === activeId) ?? fonts[0];

	const addFiles = useCallback(
		async (files: File[]) => {
			setLoading(true);
			for (const file of files) {
				try {
					const loaded = await loadFontFile(file);
					setFonts((list) => [...list, loaded]);
					setActiveId(loaded.id);
				} catch (error) {
					toast.error(`Couldn't open ${file.name}`, { description: (error as Error).message });
				}
			}
			setLoading(false);
		},
		[setFonts],
	);

	const loadSample = async () => {
		setLoading(true);
		try {
			const res = await fetch("/fonts/NotoSans-Regular.ttf");
			const blob = await res.blob();
			await addFiles([new File([blob], "NotoSans-Regular.ttf", { type: "font/ttf" })]);
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => () => {
		for (const f of fonts) document.fonts.delete(f.face);
		// biome-ignore lint/correctness/useExhaustiveDependencies: cleanup on unmount only
	}, []);

	const allFeatures = [...new Set(fonts.flatMap((f) => f.features))].sort();
	const featureCss = allFeatures
		.filter((tag) => (features[tag] ?? DEFAULT_ON.has(tag)) !== DEFAULT_ON.has(tag))
		.map((tag) => `"${tag}" ${(features[tag] ?? DEFAULT_ON.has(tag)) ? 1 : 0}`)
		.join(", ");
	const style = (font: LoadedFont, px: number) => ({
		fontFamily: `"${font.family}"`,
		fontSize: px,
		fontFeatureSettings: featureCss || "normal",
	});

	if (fonts.length === 0) {
		return (
			<DropZone
				accept={FONT_ACCEPT}
				onFiles={addFiles}
				title={loading ? "Opening…" : "Drop TTF, OTF or WOFF fonts"}
				hint="Fonts are read on your device. Drop several to compare them side by side."
			>
				<Button variant="ghost" onClick={loadSample} disabled={loading}>
					Use the sample font
				</Button>
			</DropZone>
		);
	}

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center gap-2">
				{fonts.map((f) => (
					<div
						key={f.id}
						className={cn(
							"flex items-center gap-1 rounded-md border py-0.5 pr-0.5 pl-2.5 text-sm",
							f.id === active?.id && "border-primary bg-primary/5",
						)}
					>
						<button type="button" className="cursor-pointer" onClick={() => setActiveId(f.id)}>
							{f.name}
						</button>
						<Button
							variant="ghost"
							size="icon"
							aria-label={`Remove ${f.name}`}
							onClick={() => {
								document.fonts.delete(f.face);
								setFonts((list) => list.filter((x) => x.id !== f.id));
							}}
						>
							<HugeiconsIcon icon={Cancel01Icon} />
						</Button>
					</div>
				))}
				<DropZone accept={FONT_ACCEPT} onFiles={addFiles} compact title="" className="border-0 bg-transparent p-0">
					<Button variant="ghost" onClick={loadSample} disabled={loading}>
						Sample font
					</Button>
				</DropZone>
			</div>

			<div className="grid gap-3 md:grid-cols-[1fr_220px]">
				<Textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} aria-label="Preview text" />
				<div className="flex flex-col justify-center gap-2">
					<span className="text-muted-foreground text-xs">Size: {size}px</span>
					<Slider min={8} max={200} step={1} value={[size]} onValueChange={([v]) => setSize(v)} aria-label="Font size" />
				</div>
			</div>

			{allFeatures.length > 0 && (
				<div className="flex flex-wrap gap-1.5">
					{allFeatures.map((tag) => {
						const on = features[tag] ?? DEFAULT_ON.has(tag);
						return (
							<button
								key={tag}
								type="button"
								title={FEATURE_NAMES[tag] ?? tag}
								aria-pressed={on}
								onClick={() => setFeatures((f) => ({ ...f, [tag]: !on }))}
								className={cn(
									"cursor-pointer rounded-md border px-2 py-0.5 font-mono text-xs",
									on ? "bg-secondary border-secondary-border text-secondary-foreground" : "text-muted-foreground",
								)}
							>
								{tag}
							</button>
						);
					})}
				</div>
			)}

			<Tabs defaultValue="text" className="flex flex-col gap-3">
				<TabsList>
					<TabsTrigger value="text">{fonts.length > 1 ? "Compare" : "Text"}</TabsTrigger>
					<TabsTrigger value="waterfall">Waterfall</TabsTrigger>
					<TabsTrigger value="glyphs">Glyphs</TabsTrigger>
					<TabsTrigger value="info">Info</TabsTrigger>
				</TabsList>

				<TabsContent value="text" className="mt-0">
					<div className={cn("grid gap-4", fonts.length > 1 && "md:grid-cols-2")}>
						{fonts.map((f) => (
							<Panel key={f.id} title={f.name}>
								<p className="leading-tight break-words whitespace-pre-wrap" style={style(f, size)}>
									{text}
								</p>
								<p className="break-words" style={style(f, 16)}>
									ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789 !?&amp;@#%(){"{}"}
								</p>
							</Panel>
						))}
					</div>
				</TabsContent>

				<TabsContent value="waterfall" className="mt-0">
					{active && (
						<Panel title={active.name} contentClassName="gap-2 overflow-x-hidden">
							{WATERFALL.map((px) => (
								<div key={px} className="flex items-baseline gap-3">
									<span className="text-muted-foreground w-8 shrink-0 text-right text-xs tabular-nums">{px}</span>
									<span className="truncate leading-tight" style={style(active, px)}>
										{text}
									</span>
								</div>
							))}
						</Panel>
					)}
				</TabsContent>

				<TabsContent value="glyphs" className="mt-0">
					{active && <GlyphGrid font={active} onEdit={() => onEdit(active)} />}
				</TabsContent>

				<TabsContent value="info" className="mt-0">
					{active && <FontInfo font={active} onEdit={() => onEdit(active)} />}
				</TabsContent>
			</Tabs>
		</div>
	);
}

function GlyphGrid({ font, onEdit }: { font: LoadedFont; onEdit: () => void }) {
	const [limit, setLimit] = useState(240);
	const [selected, setSelected] = useState<number | null>(null);
	const f = font.font;
	const count = f.glyphs.length;
	const upm = f.unitsPerEm;
	const cell = (index: number) => {
		const g = f.glyphs.get(index);
		const d = g.getPath(0, f.ascender, upm).toPathData(1);
		return { g, d };
	};
	const sel = selected !== null ? cell(selected) : null;
	return (
		<div className="grid gap-4 md:grid-cols-[1fr_260px]">
			<div className="flex flex-col gap-2">
				<div className="grid grid-cols-6 gap-1 sm:grid-cols-10 lg:grid-cols-12">
					{Array.from({ length: Math.min(limit, count) }, (_, i) => {
						const { g, d } = cell(i);
						return (
							<button
								key={i}
								type="button"
								onClick={() => setSelected(i)}
								title={g.name ?? `#${i}`}
								className={cn("flex aspect-square cursor-pointer items-center justify-center rounded border p-1", selected === i ? "border-primary bg-primary/10" : "hover:bg-accent")}
							>
								<svg viewBox={`0 0 ${Math.max(g.advanceWidth ?? upm, 1)} ${f.ascender - f.descender}`} className="size-full" aria-hidden>
									<path d={d} className="fill-current" />
								</svg>
							</button>
						);
					})}
				</div>
				{count > limit && (
					<Button variant="ghost" size="sm" onClick={() => setLimit((l) => l + 480)}>
						Show more ({count - limit} left)
					</Button>
				)}
			</div>
			<Panel title="Glyph">
				{sel ? (
					<>
						<svg viewBox={`0 0 ${Math.max(sel.g.advanceWidth ?? upm, 1)} ${f.ascender - f.descender}`} className="bg-accent/40 aspect-square w-full rounded" aria-hidden>
							<line x1="0" x2="100%" y1={f.ascender} y2={f.ascender} className="stroke-sky-500" strokeWidth={upm / 200} />
							<path d={sel.d} className="fill-current" />
						</svg>
						<dl className="grid grid-cols-2 gap-1 text-xs">
							<dt className="text-muted-foreground">Name</dt>
							<dd className="truncate">{sel.g.name ?? "–"}</dd>
							<dt className="text-muted-foreground">Index</dt>
							<dd>{selected}</dd>
							<dt className="text-muted-foreground">Unicode</dt>
							<dd>{sel.g.unicode !== undefined ? `U+${sel.g.unicode.toString(16).toUpperCase().padStart(4, "0")}` : "–"}</dd>
							<dt className="text-muted-foreground">Advance</dt>
							<dd>{sel.g.advanceWidth}</dd>
						</dl>
						<Button size="sm" variant="outline" onClick={onEdit}>
							<HugeiconsIcon icon={Edit02Icon} />
							Edit this font
						</Button>
					</>
				) : (
					<p className="text-muted-foreground text-sm">Click a glyph to inspect it.</p>
				)}
			</Panel>
		</div>
	);
}

function FontInfo({ font, onEdit }: { font: LoadedFont; onEdit: () => void }) {
	const f = font.font;
	const names = f.names as unknown as Record<string, { en?: string }> & { windows?: Record<string, { en?: string }> };
	const get = (k: string) => names[k]?.en ?? names.windows?.[k]?.en;
	const isCff = !!(f.tables as Record<string, unknown>).cff;
	const kernCount = Object.keys((f as unknown as { kerningPairs?: object }).kerningPairs ?? {}).length;
	const rows: [string, React.ReactNode][] = [
		["Family", get("fontFamily")],
		["Style", get("fontSubfamily")],
		["Full name", get("fullName")],
		["Version", get("version")],
		["Designer", get("designer")],
		["Manufacturer", get("manufacturer")],
		["Copyright", get("copyright")],
		["License", get("license")],
		["Outlines", isCff ? "PostScript (CFF)" : "TrueType"],
		["Glyphs", f.glyphs.length],
		["Units per em", f.unitsPerEm],
		["Ascender / descender", `${f.ascender} / ${f.descender}`],
		["Features", font.features.join(", ") || "None"],
		["Kerning pairs (kern table)", kernCount],
		["File", `${font.fileName} · ${formatBytes(font.size)}`],
	];
	return (
		<Panel title={font.name} actions={<Button size="sm" variant="outline" onClick={onEdit}><HugeiconsIcon icon={Edit02Icon} />Edit this font</Button>}>
			<dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[200px_1fr]">
				{rows
					.filter(([, v]) => v !== undefined && v !== "")
					.map(([label, value]) => (
						<div key={label} className="contents">
							<dt className="text-muted-foreground">{label}</dt>
							<dd className="break-words">{value}</dd>
						</div>
					))}
			</dl>
		</Panel>
	);
}


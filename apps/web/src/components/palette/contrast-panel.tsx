"use client";

import { useEffect, useState } from "react";
import { ArrowReloadHorizontalIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { normalizeHex } from "@/lib/palette/color";
import {
	apcaContrast,
	apcaRating,
	contrastRatio,
	nearestPassingColor,
	wcagLevels,
} from "@/lib/palette/contrast";
import { cn } from "@/utils/ui";
import { usePalette } from "./store";

export function ContrastPanel() {
	const swatches = usePalette((s) => s.swatches);
	const [fg, setFg] = useState("#ffffff");
	const [bg, setBg] = useState(swatches[0]?.hex ?? "#000000");
	const [target, setTarget] = useState(4.5);

	const ratio = contrastRatio(fg, bg);
	const levels = wcagLevels(ratio);
	const lc = apcaContrast(fg, bg);
	const suggestion = ratio < target ? nearestPassingColor(fg, bg, target) : null;

	return (
		<div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
			<div className="flex flex-col gap-4">
				<ColorChooser label="Text" value={fg} onChange={setFg} />
				<div className="flex justify-center">
					<Button variant="ghost" size="sm" onClick={() => { setFg(bg); setBg(fg); }}>
						<HugeiconsIcon icon={ArrowReloadHorizontalIcon} />
						Swap
					</Button>
				</div>
				<ColorChooser label="Background" value={bg} onChange={setBg} />
			</div>

			<div className="flex flex-col gap-4">
				<div className="flex flex-col gap-1 rounded-lg border p-5" style={{ background: bg, color: fg }}>
					<span className="text-2xl font-bold">Large heading</span>
					<span className="text-sm">
						Body text at 14px. The quick brown fox jumps over the lazy dog.
					</span>
				</div>
				<div className="flex flex-wrap items-end gap-6">
					<div className="flex flex-col">
						<span className="text-muted-foreground text-xs">WCAG 2 ratio</span>
						<span className="text-3xl font-bold tabular-nums">{ratio.toFixed(2)}:1</span>
					</div>
					<div className="flex flex-col">
						<span className="text-muted-foreground text-xs">APCA Lc</span>
						<span className="text-3xl font-bold tabular-nums">{lc.toFixed(1)}</span>
					</div>
				</div>
				<div className="flex flex-wrap gap-1.5">
					<Level pass={levels.aaNormal} label="AA text" />
					<Level pass={levels.aaLarge} label="AA large" />
					<Level pass={levels.aaaNormal} label="AAA text" />
					<Level pass={levels.aaaLarge} label="AAA large" />
					<Level pass={levels.nonText} label="UI / graphics" />
				</div>
				<p className="text-muted-foreground text-sm">APCA: {apcaRating(lc)}</p>

				<div className="flex flex-col gap-2 rounded-lg border p-3">
					<div className="flex flex-wrap items-center gap-2 text-sm">
						<span>Nearest text colour that reaches</span>
						{[3, 4.5, 7].map((t) => (
							<Button key={t} size="sm" variant={target === t ? "secondary" : "ghost"} onClick={() => setTarget(t)}>
								{t}:1
							</Button>
						))}
					</div>
					{ratio >= target ? (
						<p className="text-muted-foreground text-sm">Already passes.</p>
					) : suggestion ? (
						<div className="flex items-center gap-3">
							<span className="size-8 rounded-md border" style={{ background: suggestion }} />
							<span className="font-mono text-sm">{suggestion}</span>
							<span className="text-muted-foreground text-xs">
								{contrastRatio(suggestion, bg).toFixed(2)}:1
							</span>
							<Button size="sm" variant="outline" className="ml-auto" onClick={() => setFg(suggestion)}>
								Use it
							</Button>
						</div>
					) : (
						<p className="text-muted-foreground text-sm">No colour reaches that target on this background.</p>
					)}
				</div>
			</div>
		</div>
	);
}

function Level({ pass, label }: { pass: boolean; label: string }) {
	return (
		<span
			className={cn(
				"rounded-md border px-2 py-0.5 text-xs font-semibold",
				pass
					? "border-constructive/40 bg-constructive/10 text-constructive"
					: "border-destructive/40 bg-destructive/10 text-destructive",
			)}
		>
			{pass ? "✓" : "✕"} {label}
		</span>
	);
}

function ColorChooser({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
	const swatches = usePalette((s) => s.swatches);
	const [draft, setDraft] = useState(value);
	useEffect(() => setDraft(value), [value]);
	const choices = [...new Set([...swatches.map((s) => s.hex), "#ffffff", "#000000"])];
	return (
		<div className="flex flex-col gap-2">
			<span className="text-muted-foreground text-xs font-medium">{label}</span>
			<div className="flex items-center gap-2">
				<label className="relative size-9 shrink-0 cursor-pointer overflow-hidden rounded-md border" style={{ background: value }}>
					<input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label={`${label} colour`} />
				</label>
				<Input
					size="sm"
					className="font-mono"
					value={draft}
					onChange={(e) => {
						setDraft(e.target.value);
						const hex = normalizeHex(e.target.value);
						if (hex) onChange(hex);
					}}
				/>
			</div>
			<div className="flex flex-wrap gap-1.5">
				{choices.map((hex) => (
					<button
						key={hex}
						type="button"
						title={hex}
						aria-label={`Use ${hex}`}
						onClick={() => onChange(hex)}
						className={cn("size-6 cursor-pointer rounded border", hex === value && "ring-primary ring-2 ring-offset-1")}
						style={{ background: hex }}
					/>
				))}
			</div>
		</div>
	);
}

"use client";

import { useEffect, useState } from "react";
import { ColorPickerIcon, Copy01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	formatHsl,
	formatOklch,
	formatRgb,
	hexToHsl,
	hexToOklch,
	hexToRgb,
	hslToHex,
	normalizeHex,
	oklchToHex,
	rgbToHex,
} from "@/lib/palette/color";
import { usePalette, useSelectedSwatch } from "./store";
import { copyText } from "./copy";
import { hasEyeDropper, pickScreenColor } from "./eyedropper";

export function SwatchEditor() {
	const swatch = useSelectedSwatch();
	const updateHex = usePalette((s) => s.updateHex);
	const [eyeDropper, setEyeDropper] = useState(false);
	useEffect(() => setEyeDropper(hasEyeDropper()), []);
	if (!swatch) return null;
	const hex = swatch.hex;
	const set = (next: string | null) => {
		if (next && next !== hex) updateHex(swatch.id, next);
	};

	const rgb = hexToRgb(hex);
	const hsl = hexToHsl(hex);
	const ok = hexToOklch(hex);

	return (
		<div className="grid gap-6 md:grid-cols-[200px_1fr]">
			<div className="flex flex-col gap-3">
				<label className="relative block aspect-square w-full cursor-pointer overflow-hidden rounded-lg border" style={{ background: hex }}>
					<input
						type="color"
						value={hex}
						onChange={(event) => set(event.target.value)}
						className="absolute inset-0 size-full cursor-pointer opacity-0"
						aria-label="Pick colour"
					/>
				</label>
				{eyeDropper && (
					<Button
						variant="outline"
						onClick={async () => set(await pickScreenColor())}
					>
						<HugeiconsIcon icon={ColorPickerIcon} />
						Pick from screen
					</Button>
				)}
			</div>
			<div className="flex flex-col gap-4">
				<FormatRow label="HEX" copy={hex}>
					<TextField value={hex} onCommit={(v) => set(normalizeHex(v))} className="font-mono" />
				</FormatRow>
				<FormatRow label="RGB" copy={formatRgb(hex)}>
					<NumberTriplet
						values={[rgb.r, rgb.g, rgb.b]}
						labels={["R", "G", "B"]}
						max={[255, 255, 255]}
						step={[1, 1, 1]}
						onCommit={([r, g, b]) => set(rgbToHex({ r, g, b }))}
					/>
				</FormatRow>
				<FormatRow label="HSL" copy={formatHsl(hex)}>
					<NumberTriplet
						values={[Math.round(hsl.h || 0), Math.round(hsl.s * 100), Math.round(hsl.l * 100)]}
						labels={["H", "S%", "L%"]}
						max={[360, 100, 100]}
						step={[1, 1, 1]}
						onCommit={([h, s, l]) => set(hslToHex({ h, s: s / 100, l: l / 100 }))}
					/>
				</FormatRow>
				<FormatRow label="OKLCH" copy={formatOklch(hex)}>
					<NumberTriplet
						values={[+(ok.l * 100).toFixed(1), +ok.c.toFixed(3), Math.round(ok.h || 0)]}
						labels={["L%", "C", "H"]}
						max={[100, 0.4, 360]}
						step={[0.5, 0.005, 1]}
						onCommit={([l, c, h]) => set(oklchToHex({ l: l / 100, c, h }))}
					/>
				</FormatRow>
			</div>
		</div>
	);
}

function FormatRow({ label, copy, children }: { label: string; copy: string; children: React.ReactNode }) {
	return (
		<div className="flex items-center gap-3">
			<span className="text-muted-foreground w-12 shrink-0 text-xs font-semibold">{label}</span>
			<div className="min-w-0 flex-1">{children}</div>
			<Button variant="ghost" size="icon" aria-label={`Copy ${label}`} title={copy} onClick={() => copyText(copy)}>
				<HugeiconsIcon icon={Copy01Icon} />
			</Button>
		</div>
	);
}

/** A text input that only reports its value on blur or Enter. */
function TextField({
	value,
	onCommit,
	className,
}: {
	value: string;
	onCommit: (value: string) => void;
	className?: string;
}) {
	const [draft, setDraft] = useState(value);
	useEffect(() => setDraft(value), [value]);
	return (
		<Input
			size="sm"
			value={draft}
			className={className}
			onChange={(event) => setDraft(event.target.value)}
			onBlur={() => onCommit(draft)}
			onKeyDown={(event) => {
				if (event.key === "Enter") onCommit(draft);
			}}
		/>
	);
}

function NumberTriplet({
	values,
	labels,
	max,
	step,
	onCommit,
}: {
	values: [number, number, number];
	labels: [string, string, string];
	max: [number, number, number];
	step: [number, number, number];
	onCommit: (values: [number, number, number]) => void;
}) {
	const [draft, setDraft] = useState(values.map(String));
	const key = values.join(",");
	// biome-ignore lint/correctness/useExhaustiveDependencies: reset when the colour changes
	useEffect(() => setDraft(values.map(String)), [key]);
	const commit = () => {
		const parsed = draft.map((v, i) => Math.min(max[i], Math.max(0, Number(v) || 0))) as [number, number, number];
		onCommit(parsed);
	};
	return (
		<div className="grid grid-cols-3 gap-2">
			{draft.map((v, i) => (
				<label key={labels[i]} className="relative">
					<span className="text-muted-foreground pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-[10px] font-semibold">
						{labels[i]}
					</span>
					<Input
						size="sm"
						type="number"
						inputMode="decimal"
						min={0}
						max={max[i]}
						step={step[i]}
						value={v}
						className="pl-8 font-mono"
						onChange={(event) => {
							const next = [...draft];
							next[i] = event.target.value;
							setDraft(next);
						}}
						onBlur={commit}
						onKeyDown={(event) => {
							if (event.key === "Enter") commit();
						}}
					/>
				</label>
			))}
		</div>
	);
}

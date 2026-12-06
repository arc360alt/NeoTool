"use client";

import { useEffect, useRef, useState } from "react";
import { nanoid } from "nanoid";
import { Add01Icon, Cancel01Icon, Copy01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { gradientCss, type Gradient, type GradientStop } from "@/lib/palette/gradient";
import { cn } from "@/utils/ui";
import { usePalette } from "./store";
import { copyText } from "./copy";

function stopsFrom(colors: string[]): GradientStop[] {
	const pick = colors.slice(0, 3);
	return pick.map((color, i) => ({ id: nanoid(6), color, position: (i / Math.max(1, pick.length - 1)) * 100 }));
}

export function GradientPanel() {
	const swatches = usePalette((s) => s.swatches);
	const [gradient, setGradient] = useState<Gradient>(() => ({
		type: "linear",
		angle: 90,
		stops: stopsFrom(swatches.map((s) => s.hex)),
	}));
	const [activeId, setActiveId] = useState(gradient.stops[0].id);
	const barRef = useRef<HTMLDivElement>(null);
	const dragging = useRef<string | null>(null);

	const css = gradientCss(gradient);
	const active = gradient.stops.find((s) => s.id === activeId) ?? gradient.stops[0];

	const updateStop = (id: string, patch: Partial<GradientStop>) =>
		setGradient((g) => ({ ...g, stops: g.stops.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));

	useEffect(() => {
		const onMove = (event: PointerEvent) => {
			const id = dragging.current;
			const bar = barRef.current;
			if (!id || !bar) return;
			const rect = bar.getBoundingClientRect();
			const position = Math.min(100, Math.max(0, ((event.clientX - rect.left) / rect.width) * 100));
			updateStop(id, { position });
		};
		const onUp = () => {
			dragging.current = null;
		};
		window.addEventListener("pointermove", onMove);
		window.addEventListener("pointerup", onUp);
		return () => {
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("pointerup", onUp);
		};
	}, []);

	return (
		<div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
			<div className="flex flex-col gap-4">
				<div className="aspect-[2/1] w-full rounded-lg border" style={{ background: css }} />
				<div className="relative pt-1 pb-5">
					<div
						ref={barRef}
						className="h-6 w-full rounded-md border"
						style={{ background: gradientCss({ ...gradient, type: "linear", angle: 90 }) }}
					/>
					{gradient.stops.map((stop) => (
						<button
							key={stop.id}
							type="button"
							aria-label={`Stop at ${Math.round(stop.position)}%`}
							onPointerDown={(event) => {
								event.preventDefault();
								dragging.current = stop.id;
								setActiveId(stop.id);
							}}
							className={cn(
								"absolute top-6 size-4 -translate-x-1/2 cursor-ew-resize rounded-full border-2 border-white shadow",
								stop.id === active.id && "ring-primary ring-2",
							)}
							style={{ left: `${stop.position}%`, background: stop.color }}
						/>
					))}
				</div>
				<div className="bg-accent/50 flex items-start gap-2 rounded-lg border p-3">
					<code className="min-w-0 flex-1 text-xs break-all">background: {css};</code>
					<Button variant="ghost" size="icon" aria-label="Copy CSS" onClick={() => copyText(`background: ${css};`, "Copied CSS")}>
						<HugeiconsIcon icon={Copy01Icon} />
					</Button>
				</div>
			</div>

			<div className="flex flex-col gap-4">
				<div className="flex gap-1">
					{(["linear", "radial"] as const).map((type) => (
						<Button key={type} size="sm" variant={gradient.type === type ? "secondary" : "ghost"} onClick={() => setGradient((g) => ({ ...g, type }))}>
							{type === "linear" ? "Linear" : "Radial"}
						</Button>
					))}
				</div>
				{gradient.type === "linear" && (
					<div className="flex flex-col gap-2">
						<span className="text-muted-foreground text-xs">Angle: {Math.round(gradient.angle)}°</span>
						<Slider min={0} max={360} step={1} value={[gradient.angle]} onValueChange={([angle]) => setGradient((g) => ({ ...g, angle }))} aria-label="Angle" />
					</div>
				)}
				<div className="flex flex-col gap-2">
					<span className="text-muted-foreground text-xs">Stops</span>
					{[...gradient.stops].sort((a, b) => a.position - b.position).map((stop) => (
						<div key={stop.id} className={cn("flex items-center gap-2 rounded-md border p-1.5", stop.id === active.id && "border-primary/60")}>
							<label className="relative size-7 shrink-0 cursor-pointer overflow-hidden rounded border" style={{ background: stop.color }}>
								<input type="color" value={stop.color} onChange={(e) => updateStop(stop.id, { color: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Stop colour" />
							</label>
							<button type="button" className="font-mono text-xs" onClick={() => setActiveId(stop.id)}>
								{stop.color}
							</button>
							<span className="text-muted-foreground ml-auto text-xs tabular-nums">{Math.round(stop.position)}%</span>
							<Button
								variant="ghost"
								size="icon"
								aria-label="Remove stop"
								disabled={gradient.stops.length <= 2}
								onClick={() => setGradient((g) => ({ ...g, stops: g.stops.filter((s) => s.id !== stop.id) }))}
							>
								<HugeiconsIcon icon={Cancel01Icon} />
							</Button>
						</div>
					))}
					<div className="flex flex-wrap gap-1.5">
						<Button
							variant="outline"
							size="sm"
							onClick={() => {
								const id = nanoid(6);
								setGradient((g) => ({ ...g, stops: [...g.stops, { id, color: active.color, position: 50 }] }));
								setActiveId(id);
							}}
						>
							<HugeiconsIcon icon={Add01Icon} />
							Add stop
						</Button>
						<Button variant="ghost" size="sm" onClick={() => setGradient((g) => ({ ...g, stops: stopsFrom(swatches.map((s) => s.hex)) }))}>
							Reset from palette
						</Button>
					</div>
					<div className="flex flex-wrap gap-1.5">
						{swatches.map((s) => (
							<button key={s.id} type="button" title={`Set stop to ${s.hex}`} onClick={() => updateStop(active.id, { color: s.hex })} className="size-6 cursor-pointer rounded border" style={{ background: s.hex }} />
						))}
					</div>
				</div>
			</div>
		</div>
	);
}

"use client";

import { useEffect, useRef, useState } from "react";
import { glyphSvgPath, type Contour, type FontProject, type GlyphData, type Point } from "@/lib/font/model";
import { useOverlayStore } from "@/lib/overlay-store";
import { cn } from "@/utils/ui";
import { useEditor } from "./store";

const key = (c: number, p: number) => `${c}:${p}`;
const parseKey = (k: string) => k.split(":").map(Number) as [number, number];

type Drag =
	| { kind: "points"; start: { x: number; y: number }; original: Contour[] }
	| { kind: "advance"; startX: number; original: number }
	| null;

function distToSegment(p: { x: number; y: number }, a: Point, b: Point) {
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	const len = dx * dx + dy * dy;
	const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
	return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function GlyphCanvas({ project, glyph }: { project: FontProject; glyph: GlyphData }) {
	const svgRef = useRef<SVGSVGElement>(null);
	const groupRef = useRef<SVGGElement>(null);
	const drag = useRef<Drag>(null);
	const [zoom, setZoom] = useState(1);
	const tool = useEditor((s) => s.tool);
	const selection = useEditor((s) => s.selection);
	const penContour = useEditor((s) => s.penContour);
	const { setSelection, setContours, updateGlyph, checkpoint, setPenContour, undo, redo, setTool } = useEditor.getState();

	const upm = project.unitsPerEm;
	const pad = upm * 0.2;
	const width = Math.max(glyph.advanceWidth, upm * 0.5) + pad * 2;
	const top = Math.max(project.ascender, project.capHeight) + pad;
	const bottom = Math.min(project.descender, 0) - pad;
	const height = top - bottom;
	const vw = width / zoom;
	const vh = height / zoom;
	const viewBox = `${-pad + (width - vw) / 2} ${-top + (height - vh) / 2} ${vw} ${vh}`;
	// Screen-constant sizes, in font units.
	const unit = (height / zoom) / 600;
	const r = 5 * unit;

	const toFont = (event: { clientX: number; clientY: number }) => {
		const group = groupRef.current;
		const svg = svgRef.current;
		if (!group || !svg) return { x: 0, y: 0 };
		const pt = svg.createSVGPoint();
		pt.x = event.clientX;
		pt.y = event.clientY;
		const m = group.getScreenCTM();
		const p = m ? pt.matrixTransform(m.inverse()) : pt;
		return { x: Math.round(p.x), y: Math.round(p.y) };
	};

	const contours = glyph.contours;
	const write = (next: Contour[], commit = true) => setContours(glyph.id, next, { commit });

	const deleteSelected = () => {
		if (selection.size === 0) return;
		const next = contours
			.map((c, ci) => c.filter((_, pi) => !selection.has(key(ci, pi))))
			.filter((c) => c.length >= 2);
		write(next);
		setSelection(new Set());
	};

	const toggleSelected = () => {
		if (selection.size === 0) return;
		write(contours.map((c, ci) => c.map((p, pi) => (selection.has(key(ci, pi)) ? { ...p, on: !p.on } : p))));
	};

	const nudge = (dx: number, dy: number) => {
		if (selection.size === 0) return;
		write(contours.map((c, ci) => c.map((p, pi) => (selection.has(key(ci, pi)) ? { ...p, x: p.x + dx, y: p.y + dy } : p))));
	};

	// Ctrl/⌘ + wheel zooms; a non-passive listener so the page doesn't scroll.
	useEffect(() => {
		const svg = svgRef.current;
		if (!svg) return;
		const onWheel = (event: WheelEvent) => {
			if (!event.ctrlKey && !event.metaKey) return;
			event.preventDefault();
			setZoom((z) => Math.min(8, Math.max(0.5, z * (event.deltaY < 0 ? 1.1 : 0.9))));
		};
		svg.addEventListener("wheel", onWheel, { passive: false });
		return () => svg.removeEventListener("wheel", onWheel);
	}, []);

	// Keyboard shortcuts while the editor is on screen.
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement | null;
			if (target?.closest("input, textarea, select, [contenteditable=true]")) return;
			if (useOverlayStore.getState().overlayDepth > 0) return;
			const mod = event.ctrlKey || event.metaKey;
			if (mod && event.key.toLowerCase() === "z") {
				event.preventDefault();
				if (event.shiftKey) redo();
				else undo();
			} else if (mod && event.key.toLowerCase() === "y") {
				event.preventDefault();
				redo();
			} else if (mod && event.key.toLowerCase() === "a") {
				event.preventDefault();
				setSelection(new Set(contours.flatMap((c, ci) => c.map((_, pi) => key(ci, pi)))));
			} else if (event.key === "Delete" || event.key === "Backspace") {
				event.preventDefault();
				deleteSelected();
			} else if (event.key.startsWith("Arrow")) {
				event.preventDefault();
				const step = event.shiftKey ? 10 : 1;
				const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[event.key];
				if (d) nudge(d[0], d[1]);
			} else if (event.key === "Escape" || event.key === "Enter") {
				setPenContour(null);
				if (event.key === "Escape") setSelection(new Set());
			} else if (!mod && event.key.toLowerCase() === "v") setTool("select");
			else if (!mod && event.key.toLowerCase() === "p") setTool("pen");
			else if (!mod && event.key.toLowerCase() === "i") setTool("insert");
			else if (!mod && event.key.toLowerCase() === "c") toggleSelected();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	});

	const onPointDown = (event: React.PointerEvent, ci: number, pi: number) => {
		event.stopPropagation();
		if (tool === "pen" && penContour === ci && pi === 0 && contours[ci].length >= 3) {
			setPenContour(null); // Clicking the first point closes the contour.
			return;
		}
		const k = key(ci, pi);
		let next = selection;
		if (event.shiftKey) {
			next = new Set(selection);
			if (next.has(k)) next.delete(k);
			else next.add(k);
		} else if (!selection.has(k)) {
			next = new Set([k]);
		}
		setSelection(next);
		checkpoint();
		drag.current = { kind: "points", start: toFont(event), original: contours };
		svgRef.current?.setPointerCapture(event.pointerId);
	};

	const onBackgroundDown = (event: React.PointerEvent) => {
		const p = toFont(event);
		if (tool === "pen") {
			const point: Point = { x: p.x, y: p.y, on: !event.shiftKey };
			if (penContour === null || !contours[penContour]) {
				write([...contours, [point]]);
				setPenContour(contours.length);
				setSelection(new Set([key(contours.length, 0)]));
			} else {
				const next = contours.map((c, ci) => (ci === penContour ? [...c, point] : c));
				write(next);
				setSelection(new Set([key(penContour, next[penContour].length - 1)]));
			}
			return;
		}
		if (tool === "insert") {
			let best: { ci: number; pi: number; d: number } | null = null;
			contours.forEach((c, ci) => {
				c.forEach((a, pi) => {
					const b = c[(pi + 1) % c.length];
					const d = distToSegment(p, a, b);
					if (!best || d < best.d) best = { ci, pi, d };
				});
			});
			const hit = best as { ci: number; pi: number; d: number } | null;
			if (hit && hit.d < 40 * unit) {
				const next = contours.map((c, ci) =>
					ci === hit.ci ? [...c.slice(0, hit.pi + 1), { x: p.x, y: p.y, on: true }, ...c.slice(hit.pi + 1)] : c,
				);
				write(next);
				setSelection(new Set([key(hit.ci, hit.pi + 1)]));
			}
			return;
		}
		if (!event.shiftKey) setSelection(new Set());
	};

	const onMove = (event: React.PointerEvent) => {
		const state = drag.current;
		if (!state) return;
		if (state.kind === "points") {
			const p = toFont(event);
			const dx = p.x - state.start.x;
			const dy = p.y - state.start.y;
			write(
				state.original.map((c, ci) =>
					c.map((pt, pi) => (selection.has(key(ci, pi)) ? { ...pt, x: pt.x + dx, y: pt.y + dy } : pt)),
				),
				false,
			);
		} else {
			const p = toFont(event);
			updateGlyph(glyph.id, { advanceWidth: Math.max(0, state.original + p.x - state.startX) }, { commit: false });
		}
	};

	const endDrag = () => {
		drag.current = null;
	};

	const guides = [
		{ y: project.ascender, label: "Ascender" },
		{ y: project.capHeight, label: "Cap height" },
		{ y: project.xHeight, label: "x-height" },
		{ y: 0, label: "Baseline" },
		{ y: project.descender, label: "Descender" },
	];

	const path = glyphSvgPath(glyph);

	return (
		<div className="relative">
			<svg
				ref={svgRef}
				viewBox={viewBox}
				className={cn(
					"bg-background block aspect-square w-full touch-none rounded-lg border select-none",
					tool === "pen" ? "cursor-crosshair" : tool === "insert" ? "cursor-copy" : "cursor-default",
				)}
				onPointerDown={onBackgroundDown}
				onPointerMove={onMove}
				onPointerUp={endDrag}
				onPointerCancel={endDrag}
				role="application"
				aria-label={`Outline editor for ${glyph.name}`}
			>
				<g ref={groupRef} transform="scale(1 -1)">
					{guides.map((g) => (
						<g key={g.label}>
							<line
								x1={-pad * 4}
								x2={width * 4}
								y1={g.y}
								y2={g.y}
								className={g.y === 0 ? "stroke-sky-500" : "stroke-muted-foreground/40"}
								strokeWidth={unit}
								strokeDasharray={g.y === 0 ? undefined : `${4 * unit} ${4 * unit}`}
							/>
							<text
								x={-pad + 6 * unit}
								y={-g.y - 4 * unit}
								transform="scale(1 -1)"
								className="fill-muted-foreground"
								fontSize={11 * unit}
							>
								{g.label} {g.y}
							</text>
						</g>
					))}
					<line x1={0} x2={0} y1={bottom * 4} y2={top * 4} className="stroke-muted-foreground/40" strokeWidth={unit} />
					{/* Advance width handle */}
					<line
						x1={glyph.advanceWidth}
						x2={glyph.advanceWidth}
						y1={bottom * 4}
						y2={top * 4}
						className="cursor-ew-resize stroke-fuchsia-500"
						strokeWidth={2 * unit}
						onPointerDown={(event) => {
							event.stopPropagation();
							checkpoint();
							drag.current = { kind: "advance", startX: toFont(event).x, original: glyph.advanceWidth };
							svgRef.current?.setPointerCapture(event.pointerId);
						}}
					/>
					<line
						x1={glyph.advanceWidth}
						x2={glyph.advanceWidth}
						y1={bottom * 4}
						y2={top * 4}
						stroke="transparent"
						strokeWidth={12 * unit}
						className="cursor-ew-resize"
						onPointerDown={(event) => {
							event.stopPropagation();
							checkpoint();
							drag.current = { kind: "advance", startX: toFont(event).x, original: glyph.advanceWidth };
							svgRef.current?.setPointerCapture(event.pointerId);
						}}
					/>

					<path d={path} className="fill-foreground/15 stroke-foreground" strokeWidth={1.5 * unit} fillRule="nonzero" />

					{/* Handles: lines from off-curve points to their neighbours. */}
					{contours.map((c, ci) =>
						c.map((p, pi) => {
							if (p.on) return null;
							const prev = c[(pi - 1 + c.length) % c.length];
							const next = c[(pi + 1) % c.length];
							return (
								// biome-ignore lint/suspicious/noArrayIndexKey: points are positional
								<g key={`h${ci}-${pi}`}>
									<line x1={prev.x} y1={prev.y} x2={p.x} y2={p.y} className="stroke-sky-500/70" strokeWidth={unit} />
									<line x1={next.x} y1={next.y} x2={p.x} y2={p.y} className="stroke-sky-500/70" strokeWidth={unit} />
								</g>
							);
						}),
					)}

					{contours.map((c, ci) =>
						c.map((p, pi) => {
							const selected = selection.has(key(ci, pi));
							const first = pi === 0;
							const common = {
								onPointerDown: (event: React.PointerEvent) => onPointDown(event, ci, pi),
								onDoubleClick: (event: React.MouseEvent) => {
									event.stopPropagation();
									write(contours.map((cc, cci) => (cci === ci ? cc.map((pp, ppi) => (ppi === pi ? { ...pp, on: !pp.on } : pp)) : cc)));
								},
								className: cn(
									"cursor-move",
									selected ? "fill-primary stroke-primary" : p.on ? "fill-background stroke-foreground" : "fill-background stroke-sky-500",
								),
								strokeWidth: 1.5 * unit,
							};
							return p.on ? (
								// biome-ignore lint/suspicious/noArrayIndexKey: points are positional
								<rect key={`p${ci}-${pi}`} x={p.x - r} y={p.y - r} width={r * 2} height={r * 2} {...common} rx={first ? r : 0} />
							) : (
								// biome-ignore lint/suspicious/noArrayIndexKey: points are positional
								<circle key={`p${ci}-${pi}`} cx={p.x} cy={p.y} r={r * 0.85} {...common} />
							);
						}),
					)}
				</g>
			</svg>
			<div className="bg-background/80 absolute right-2 bottom-2 flex items-center gap-1 rounded-md border px-1 text-xs">
				<button type="button" className="px-1.5 py-0.5" onClick={() => setZoom((z) => Math.max(0.5, z / 1.25))} aria-label="Zoom out">
					−
				</button>
				<button type="button" className="tabular-nums" onClick={() => setZoom(1)}>
					{Math.round(zoom * 100)}%
				</button>
				<button type="button" className="px-1.5 py-0.5" onClick={() => setZoom((z) => Math.min(8, z * 1.25))} aria-label="Zoom in">
					+
				</button>
			</div>
		</div>
	);
}

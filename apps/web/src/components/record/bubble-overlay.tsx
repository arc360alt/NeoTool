"use client";

import { useRef } from "react";
import { clampBubble, type Bubble } from "@/lib/record/bubble";
import { cn } from "@/utils/ui";

/**
 * Draggable/resizable outline over the composited preview. Positions are
 * fractions of the frame, so the overlay works at any preview size.
 */
export function BubbleOverlay({
	bubble,
	frame,
	onChange,
}: {
	bubble: Bubble;
	frame: { width: number; height: number };
	onChange: (bubble: Bubble) => void;
}) {
	const ref = useRef<HTMLDivElement>(null);
	const drag = useRef<{ mode: "move" | "resize"; startX: number; startY: number; start: Bubble } | null>(null);

	const onPointerMove = (event: React.PointerEvent) => {
		const state = drag.current;
		const box = ref.current?.getBoundingClientRect();
		if (!state || !box) return;
		const dx = (event.clientX - state.startX) / box.width;
		const dy = (event.clientY - state.startY) / box.height;
		const short = Math.min(box.width, box.height);
		const next =
			state.mode === "move"
				? { ...state.start, x: state.start.x + dx, y: state.start.y + dy }
				: {
						...state.start,
						size: state.start.size + ((event.clientX - state.startX + event.clientY - state.startY) / 2 / short) * 2,
					};
		onChange(clampBubble(next, frame.width, frame.height));
	};

	const begin = (mode: "move" | "resize") => (event: React.PointerEvent) => {
		event.stopPropagation();
		(event.target as HTMLElement).setPointerCapture(event.pointerId);
		drag.current = { mode, startX: event.clientX, startY: event.clientY, start: bubble };
	};

	const short = Math.min(frame.width, frame.height);
	const d = bubble.size * short;
	const style = {
		left: `${((bubble.x * frame.width - d / 2) / frame.width) * 100}%`,
		top: `${((bubble.y * frame.height - d / 2) / frame.height) * 100}%`,
		width: `${(d / frame.width) * 100}%`,
		height: `${(d / frame.height) * 100}%`,
	};

	return (
		<div ref={ref} className="pointer-events-none absolute inset-0">
			<div
				role="slider"
				aria-label="Webcam bubble position"
				aria-valuenow={Math.round(bubble.x * 100)}
				tabIndex={0}
				onPointerDown={begin("move")}
				onPointerMove={onPointerMove}
				onPointerUp={() => {
					drag.current = null;
				}}
				className={cn(
					"group pointer-events-auto absolute cursor-move border-2 border-dashed border-transparent hover:border-white/80",
					bubble.shape === "circle" ? "rounded-full" : "rounded-[18%]",
				)}
				style={style}
			>
				<div
					onPointerDown={begin("resize")}
					onPointerMove={onPointerMove}
					onPointerUp={() => {
						drag.current = null;
					}}
					aria-label="Resize webcam bubble"
					className="bg-primary absolute right-[8%] bottom-[8%] size-4 cursor-nwse-resize rounded-full border-2 border-white opacity-0 shadow group-hover:opacity-100"
				/>
			</div>
		</div>
	);
}

"use client";

import { useRef } from "react";
import { formatDuration } from "@/lib/files";

/** Two-handle range for trimming, in seconds. */
export function TrimBar({
	duration,
	start,
	end,
	current,
	onChange,
	onSeek,
}: {
	duration: number;
	start: number;
	end: number;
	current: number;
	onChange: (start: number, end: number) => void;
	onSeek: (time: number) => void;
}) {
	const bar = useRef<HTMLDivElement>(null);
	const handle = useRef<"start" | "end" | null>(null);
	const pct = (t: number) => `${(duration > 0 ? t / duration : 0) * 100}%`;
	const timeAt = (clientX: number) => {
		const rect = bar.current?.getBoundingClientRect();
		if (!rect) return 0;
		return Math.min(duration, Math.max(0, ((clientX - rect.left) / rect.width) * duration));
	};
	const move = (event: React.PointerEvent) => {
		if (!handle.current) return;
		const t = timeAt(event.clientX);
		if (handle.current === "start") {
			const s = Math.min(t, end - 0.2);
			onChange(Math.max(0, s), end);
			onSeek(Math.max(0, s));
		} else {
			const e = Math.max(t, start + 0.2);
			onChange(start, Math.min(duration, e));
			onSeek(Math.min(duration, e));
		}
	};
	const grab = (which: "start" | "end") => (event: React.PointerEvent) => {
		event.stopPropagation();
		(event.target as HTMLElement).setPointerCapture(event.pointerId);
		handle.current = which;
	};

	return (
		<div className="flex flex-col gap-1.5">
			<div
				ref={bar}
				className="bg-accent relative h-10 cursor-pointer rounded-md border select-none"
				onPointerDown={(event) => onSeek(timeAt(event.clientX))}
			>
				<div className="bg-primary/20 border-primary absolute inset-y-0 border-y-2" style={{ left: pct(start), right: `calc(100% - ${pct(end)})` }} />
				<div className="absolute inset-y-0 w-0.5 bg-white mix-blend-difference" style={{ left: pct(current) }} />
				{(["start", "end"] as const).map((which) => (
					<div
						key={which}
						role="slider"
						tabIndex={0}
						aria-label={which === "start" ? "Trim start" : "Trim end"}
						aria-valuenow={which === "start" ? start : end}
						onPointerDown={grab(which)}
						onPointerMove={move}
						onPointerUp={() => {
							handle.current = null;
						}}
						onKeyDown={(event) => {
							const delta = event.key === "ArrowLeft" ? -0.1 : event.key === "ArrowRight" ? 0.1 : 0;
							if (!delta) return;
							if (which === "start") onChange(Math.max(0, Math.min(end - 0.2, start + delta)), end);
							else onChange(start, Math.min(duration, Math.max(start + 0.2, end + delta)));
						}}
						className="bg-primary absolute inset-y-0 w-3 -translate-x-1/2 cursor-ew-resize rounded-sm"
						style={{ left: pct(which === "start" ? start : end) }}
					/>
				))}
			</div>
			<div className="text-muted-foreground flex justify-between text-xs tabular-nums">
				<span>Start {formatDuration(start)}</span>
				<span>Length {formatDuration(end - start)}</span>
				<span>End {formatDuration(end)}</span>
			</div>
		</div>
	);
}

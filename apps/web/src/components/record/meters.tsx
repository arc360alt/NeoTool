"use client";

import { useEffect, useRef } from "react";
import type { Meter } from "@/lib/record/session";

/** Live input level bars (RMS in dBFS, -60…0). */
export function LevelMeters({ meters }: { meters: Meter[] }) {
	const bars = useRef<(HTMLDivElement | null)[]>([]);
	useEffect(() => {
		if (meters.length === 0) return;
		const buffers = meters.map((m) => new Float32Array(m.analyser.fftSize));
		const peaks = meters.map(() => 0);
		let frame = 0;
		const tick = () => {
			meters.forEach((meter, i) => {
				meter.analyser.getFloatTimeDomainData(buffers[i]);
				let sum = 0;
				for (const v of buffers[i]) sum += v * v;
				const rms = Math.sqrt(sum / buffers[i].length);
				const db = 20 * Math.log10(Math.max(rms, 1e-5));
				const level = Math.min(1, Math.max(0, (db + 60) / 60));
				peaks[i] = Math.max(level, peaks[i] * 0.92);
				const bar = bars.current[i];
				if (bar) {
					bar.style.transform = `scaleX(${peaks[i]})`;
					bar.dataset.hot = peaks[i] > 0.92 ? "true" : "false";
				}
			});
			frame = requestAnimationFrame(tick);
		};
		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	}, [meters]);

	if (meters.length === 0) return null;
	return (
		<div className="flex flex-col gap-2">
			{meters.map((meter, i) => (
				<div key={meter.label} className="flex items-center gap-2">
					<span className="text-muted-foreground w-24 shrink-0 text-xs">{meter.label}</span>
					<div className="bg-accent h-2 flex-1 overflow-hidden rounded-full">
						<div
							ref={(el) => {
								bars.current[i] = el;
							}}
							className="h-full origin-left rounded-full bg-gradient-to-r from-emerald-500 via-lime-400 to-amber-400 transition-transform duration-75 data-[hot=true]:to-red-500"
							style={{ transform: "scaleX(0)" }}
						/>
					</div>
				</div>
			))}
		</div>
	);
}

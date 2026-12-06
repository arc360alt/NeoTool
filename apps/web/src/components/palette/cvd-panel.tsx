"use client";

import { CVD_LABELS, CVD_TYPES, simulateCvd } from "@/lib/palette/cvd";
import { usePalette } from "./store";

export function CvdPanel() {
	const swatches = usePalette((s) => s.swatches);
	const rows = [
		{ id: "normal", name: "Typical vision", note: "", colors: swatches.map((s) => s.hex) },
		...CVD_TYPES.map((type) => ({
			id: type,
			...CVD_LABELS[type],
			colors: swatches.map((s) => simulateCvd(s.hex, type)),
		})),
	];
	return (
		<div className="flex flex-col gap-3">
			{rows.map((row) => (
				<div key={row.id} className="grid items-center gap-2 sm:grid-cols-[180px_1fr]">
					<div className="flex flex-col">
						<span className="text-sm font-medium">{row.name}</span>
						{row.note && <span className="text-muted-foreground text-xs">{row.note}</span>}
					</div>
					<div className="flex h-12 overflow-hidden rounded-lg border">
						{row.colors.map((hex, i) => (
							<div key={`${swatches[i]?.id}-${row.id}`} className="flex-1" style={{ background: hex }} title={hex} />
						))}
					</div>
				</div>
			))}
			<p className="text-muted-foreground text-xs">
				Simulated with the Machado et al. (2009) model at full severity. Colours
				that look alike in a row may be hard to tell apart for people with that
				type of colour blindness.
			</p>
		</div>
	);
}

"use client";

import { Copy01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { colorFamily, readableTextColor } from "@/lib/palette/color";
import { tintsAndShades } from "@/lib/palette/scale";
import { useSelectedSwatch } from "./store";
import { copyText } from "./copy";

export function ShadesPanel() {
	const swatch = useSelectedSwatch();
	if (!swatch) return null;
	const scale = tintsAndShades(swatch.hex);
	const name = colorFamily(swatch.hex);
	const css = scale.map(({ step, hex }) => `  --color-${name}-${step}: ${hex};`).join("\n");

	return (
		<div className="flex flex-col gap-4">
			<div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-11">
				{scale.map(({ step, hex }) => {
					const isBase = hex === swatch.hex;
					return (
						<button
							key={step}
							type="button"
							onClick={() => copyText(hex)}
							className="flex cursor-pointer flex-col overflow-hidden rounded-lg border text-left"
						>
							<div
								className="flex h-16 items-end p-1.5 text-[10px] font-semibold"
								style={{ background: hex, color: readableTextColor(hex) }}
							>
								{isBase && "BASE"}
							</div>
							<div className="flex flex-col px-1.5 py-1">
								<span className="text-xs font-semibold">{step}</span>
								<span className="text-muted-foreground font-mono text-[10px] uppercase">{hex.slice(1)}</span>
							</div>
						</button>
					);
				})}
			</div>
			<div className="flex justify-end">
				<Button variant="outline" size="sm" onClick={() => copyText(`@theme {\n${css}\n}`, "Copied @theme block")}>
					<HugeiconsIcon icon={Copy01Icon} />
					Copy as Tailwind @theme
				</Button>
			</div>
		</div>
	);
}

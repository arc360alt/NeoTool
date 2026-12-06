import Link from "next/link";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { TOOLS, type ToolId } from "@/site/tools";
import { ConvertDemo, FontDemo, H264Demo, PaletteDemo, RecordDemo } from "./demos";

const DEMOS: Record<ToolId, () => React.ReactElement> = {
	record: RecordDemo,
	palette: PaletteDemo,
	convert: ConvertDemo,
	h264: H264Demo,
	font: FontDemo,
};

export function ToolCards() {
	return (
		<section id="tools" className="mx-auto max-w-5xl scroll-mt-20 px-6 pb-24">
			<div className="grid gap-6 md:grid-cols-2">
				{TOOLS.map((tool) => {
					const Demo = DEMOS[tool.id];
					return (
						<Link
							key={tool.id}
							href={tool.href}
							className="group bg-background/60 hover:border-primary/50 flex flex-col overflow-hidden rounded-xl border backdrop-blur transition-colors"
						>
							<div className="bg-accent/40 h-44 border-b">
								<Demo />
							</div>
							<div className="flex flex-1 flex-col gap-3 p-6">
								<div className="flex items-center gap-3">
									<div className="bg-secondary border-secondary-border text-secondary-foreground flex size-9 items-center justify-center rounded-md border">
										<HugeiconsIcon icon={tool.icon} className="size-5" />
									</div>
									<div className="flex flex-col">
										<h2 className="leading-tight font-semibold">{tool.name}</h2>
										<span className="text-muted-foreground text-xs">{tool.tagline}</span>
									</div>
									<HugeiconsIcon
										icon={ArrowRight01Icon}
										className="text-muted-foreground group-hover:text-foreground ml-auto size-5 transition-transform group-hover:translate-x-0.5"
									/>
								</div>
								<p className="text-muted-foreground text-sm leading-relaxed">
									{tool.description}
								</p>
								<ul className="mt-auto flex flex-wrap gap-1.5 pt-1">
									{tool.highlights.map((item) => (
										<li key={item} className="bg-accent rounded-md px-2 py-0.5 text-xs">
											{item}
										</li>
									))}
								</ul>
							</div>
						</Link>
					);
				})}
			</div>
		</section>
	);
}

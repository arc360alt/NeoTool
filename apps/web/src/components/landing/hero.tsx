import Link from "next/link";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "../ui/button";

export function Hero() {
	return (
		<div className="relative flex flex-col items-center overflow-hidden px-4 pt-20 pb-16 text-center md:pt-28">
			<HeroBackground />
			<div className="mx-auto flex w-full max-w-3xl flex-col">
				<h1 className="text-4xl font-bold tracking-tighter md:text-[4rem] md:leading-[1.05]">
					Small tools,
					<br />
					<span className="text-primary">one place</span>
				</h1>
				<p className="text-muted-foreground mx-auto mt-8 max-w-xl text-base font-light tracking-wide sm:text-xl">
					Record your screen, build colour palettes, convert files, get
					videos ready for NeoCut and edit fonts. Free, open source, and everything runs on your device.
				</p>
				<div className="mt-8 flex justify-center">
					<Button asChild size="lg" className="h-11 text-base">
						<Link href="#tools">
							Pick a tool
							<HugeiconsIcon icon={ArrowRight01Icon} className="ml-0.5" />
						</Link>
					</Button>
				</div>
			</div>
		</div>
	);
}

function HeroBackground() {
	return (
		<div aria-hidden className="pointer-events-none absolute inset-0 -z-50">
			<div
				className="absolute inset-0 opacity-[0.35] dark:opacity-25"
				style={{
					backgroundImage:
						"linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)",
					backgroundSize: "56px 56px",
					maskImage:
						"radial-gradient(ellipse 70% 60% at 50% 45%, black 30%, transparent 75%)",
					WebkitMaskImage:
						"radial-gradient(ellipse 70% 60% at 50% 45%, black 30%, transparent 75%)",
				}}
			/>
			<div className="bg-primary/20 absolute top-[18%] left-[12%] size-72 rounded-full blur-[120px]" />
			<div className="absolute right-[10%] bottom-[10%] size-80 rounded-full bg-fuchsia-500/15 blur-[130px]" />
		</div>
	);
}

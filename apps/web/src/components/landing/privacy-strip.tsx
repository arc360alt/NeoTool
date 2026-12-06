import Link from "next/link";
import {
	GithubIcon,
	SecurityLockIcon,
	SourceCodeIcon,
	FloppyDiskIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "../ui/button";
import { SOCIAL_LINKS } from "@/site/social";

const POINTS = [
	{
		icon: SecurityLockIcon,
		title: "Nothing is uploaded",
		description:
			"Recording, converting and font editing all happen in your browser. There is no server to send files to.",
	},
	{
		icon: FloppyDiskIcon,
		title: "Saved on your device",
		description:
			"Recent recordings, palettes and font projects live in your browser's storage. Clear them any time.",
	},
	{
		icon: SourceCodeIcon,
		title: "No account, no tracking",
		description: "Open the page and start. No sign-up, no analytics, no ads.",
	},
];

export function PrivacyStrip() {
	return (
		<section className="border-y">
			<div className="mx-auto grid max-w-5xl gap-8 px-6 py-14 md:grid-cols-3">
				{POINTS.map((point) => (
					<div key={point.title} className="flex flex-col gap-2">
						<HugeiconsIcon icon={point.icon} className="text-primary size-5" />
						<h3 className="font-semibold">{point.title}</h3>
						<p className="text-muted-foreground text-sm leading-relaxed">
							{point.description}
						</p>
					</div>
				))}
			</div>
		</section>
	);
}

export function OpenSource() {
	return (
		<section className="mx-auto flex max-w-3xl flex-col items-center gap-5 px-6 py-24 text-center">
			<h2 className="text-3xl font-bold tracking-tight">Open source, MIT licensed</h2>
			<p className="text-muted-foreground max-w-xl">
				NeoTool is part of NeoKit, a family of free tools that run in the
				browser. Read the code, self-host it, or help make it better.
			</p>
			<div className="flex flex-col gap-3 sm:flex-row">
				<Button asChild size="lg">
					<Link href={SOCIAL_LINKS.github} target="_blank" rel="noopener noreferrer">
						<HugeiconsIcon icon={GithubIcon} />
						View on GitHub
					</Link>
				</Button>
				<Button asChild variant="outline" size="lg">
					<Link href="/privacy">How privacy works</Link>
				</Button>
			</div>
		</section>
	);
}

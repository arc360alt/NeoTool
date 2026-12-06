import type { Metadata } from "next";
import { BasePage } from "@/app/base-page";
import { Separator } from "@/components/ui/separator";
import { SOCIAL_LINKS } from "@/site/social";
import { pageMetadata } from "@/app/metadata";

export const metadata: Metadata = pageMetadata({
	title: "Privacy",
	description:
		"Nothing leaves your device. NeoTool records, converts and edits everything locally in your browser.",
	path: "/privacy",
});

export default function PrivacyPage() {
	return (
		<BasePage
			title="Privacy"
			description="Nothing leaves your device. That's the whole policy, but here are the details."
		>
			<section className="flex flex-col gap-3">
				<h2 className="text-2xl font-semibold">Your files stay local</h2>
				<p>
					Every tool in NeoTool runs in your browser. Screen recordings,
					converted files, palettes and fonts are processed on your device and
					are never uploaded. NeoTool has no backend that could receive them.
				</p>
			</section>

			<section className="flex flex-col gap-3">
				<h2 className="text-2xl font-semibold">What's stored, and where</h2>
				<ul className="list-disc space-y-2 pl-6">
					<li>
						Recent recordings, saved palettes and font projects are kept in your
						browser's IndexedDB so you can come back to them.
					</li>
					<li>Your theme choice is kept in local storage.</li>
					<li>
						You can delete saved items inside each tool, or clear all site data
						from your browser settings.
					</li>
				</ul>
			</section>

			<section className="flex flex-col gap-3">
				<h2 className="text-2xl font-semibold">No accounts, no tracking</h2>
				<p>
					There's no sign-up, no analytics, no cookies for tracking and no ads.
					Shared palette links carry the colours in the part of the URL after{" "}
					<code>#</code>, which browsers never send to a server.
				</p>
			</section>

			<section className="flex flex-col gap-3">
				<h2 className="text-2xl font-semibold">Code downloaded on demand</h2>
				<p>
					A few conversions (for example, video formats your browser can't
					decode, such as HEVC in some browsers) use ffmpeg.wasm. The first time you need it, your browser
					downloads the ffmpeg program from the jsDelivr CDN. Only the program
					is downloaded; your files are never sent anywhere.
				</p>
			</section>

			<section className="flex flex-col gap-3">
				<h2 className="text-2xl font-semibold">Open source</h2>
				<p>
					You can read exactly how NeoTool works, or host it yourself, from the{" "}
					<a
						href={SOCIAL_LINKS.github}
						target="_blank"
						rel="noopener noreferrer"
						className="text-primary hover:underline"
					>
						source on GitHub
					</a>
					.
				</p>
			</section>

			<Separator />
			<p className="text-muted-foreground text-sm">Last updated: November 24, 2026</p>
		</BasePage>
	);
}

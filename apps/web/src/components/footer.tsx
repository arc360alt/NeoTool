import Link from "next/link";
import Image from "next/image";
import { GithubIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { DEFAULT_LOGO_URL } from "@/site/brand";
import { SOCIAL_LINKS } from "@/site/social";
import { NEOKIT, NEOKIT_APPS } from "@/site/neokit";
import { TOOLS } from "@/site/tools";

interface FooterLink {
	label: string;
	href: string;
}

const links: Record<string, FooterLink[]> = {
	Tools: [
		...TOOLS.map((tool) => ({ label: tool.name, href: tool.href })),
		{ label: "Privacy", href: "/privacy" },
	],
	NeoKit: [
		{ label: "All NeoKit apps", href: NEOKIT.url },
		...NEOKIT_APPS.map((app) => ({ label: app.name, href: app.url })),
	],
	Source: [
		{ label: "NeoTool on GitHub", href: SOCIAL_LINKS.github },
		{ label: "Report an issue", href: `${SOCIAL_LINKS.github}/issues` },
	],
};

export function Footer() {
	return (
		<footer className="bg-background border-t">
			<div className="mx-auto max-w-5xl px-8 py-10">
				<div className="mb-8 grid grid-cols-1 gap-12 md:grid-cols-2">
					<div className="max-w-sm">
						<div className="mb-4 flex items-center gap-2">
							<Image
								src={DEFAULT_LOGO_URL}
								alt="NeoTool"
								width={24}
								height={24}
								className="invert dark:invert-0"
							/>
							<span className="text-lg font-bold">NeoTool</span>
						</div>
						<p className="text-muted-foreground mb-5 text-sm">
							Small creative tools that run entirely in your browser. Part of{" "}
							<Link
								href={NEOKIT.url}
								className="hover:text-foreground underline underline-offset-4"
							>
								NeoKit
							</Link>
							.
						</p>
						<Link
							href={SOCIAL_LINKS.github}
							className="text-muted-foreground hover:text-foreground transition-colors"
							target="_blank"
							rel="noopener noreferrer"
							aria-label="GitHub"
						>
							<HugeiconsIcon icon={GithubIcon} className="size-5" />
						</Link>
					</div>

					<div className="flex flex-wrap items-start gap-12 py-2">
						{Object.entries(links).map(([category, items]) => (
							<div key={category} className="flex flex-col gap-2">
								<h3 className="text-foreground font-semibold">{category}</h3>
								<ul className="space-y-2 text-sm">
									{items.map((link) => (
										<li key={link.href}>
											<Link
												href={link.href}
												className="text-muted-foreground hover:text-foreground transition-colors"
												{...(link.href.startsWith("http") && {
													target: "_blank",
													rel: "noopener noreferrer",
												})}
											>
												{link.label}
											</Link>
										</li>
									))}
								</ul>
							</div>
						))}
					</div>
				</div>

				<div className="text-muted-foreground pt-2 text-sm">
					© {new Date().getFullYear()} NeoTool. MIT licensed. Nothing you open
					here leaves your device.
				</div>
			</div>
		</footer>
	);
}

"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { GithubIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "./ui/button";
import { ThemeToggle } from "./theme-toggle";
import { cn } from "@/utils/ui";
import { DEFAULT_LOGO_URL } from "@/site/brand";
import { SOCIAL_LINKS } from "@/site/social";
import { TOOLS } from "@/site/tools";

export function Header() {
	const pathname = usePathname();

	return (
		<header className="bg-background/85 sticky top-0 z-30 border-b backdrop-blur-md">
			<div className="flex h-14 w-full items-center gap-4 px-4 md:px-6">
				<Link href="/" className="flex shrink-0 items-center gap-2.5">
					<Image
						src={DEFAULT_LOGO_URL}
						alt="NeoTool logo"
						className="invert dark:invert-0"
						width={26}
						height={26}
						priority
					/>
					<span className="hidden text-base font-bold tracking-tight sm:inline">
						NeoTool
					</span>
				</Link>

				<nav
					aria-label="Tools"
					className="[scrollbar-width:none] flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
				>
					{TOOLS.map((tool) => {
						const active = pathname?.startsWith(tool.href);
						return (
							<Link
								key={tool.id}
								href={tool.href}
								aria-current={active ? "page" : undefined}
								title={tool.name}
								className={cn(
									"flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-transparent px-2.5 text-sm font-medium transition-colors",
									active
										? "bg-secondary border-secondary-border text-secondary-foreground"
										: "text-muted-foreground hover:text-foreground hover:bg-accent",
								)}
							>
								<HugeiconsIcon icon={tool.icon} className="size-4" />
								<span className="hidden md:inline">{tool.name}</span>
							</Link>
						);
					})}
				</nav>

				<div className="flex shrink-0 items-center gap-1.5">
					<Button asChild variant="ghost" size="icon" className="size-8">
						<Link
							href={SOCIAL_LINKS.github}
							target="_blank"
							rel="noopener noreferrer"
							aria-label="NeoTool on GitHub"
						>
							<HugeiconsIcon icon={GithubIcon} className="!size-[1.1rem]" />
						</Link>
					</Button>
					<ThemeToggle />
				</div>
			</div>
		</header>
	);
}

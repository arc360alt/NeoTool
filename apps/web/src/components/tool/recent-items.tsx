"use client";

import { Delete02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import type { RecentItem } from "@/lib/storage";
import { formatBytes } from "@/lib/files";
import { cn } from "@/utils/ui";

interface RecentItemsProps<T> {
	items: RecentItem<T>[];
	onOpen: (item: RecentItem<T>) => void;
	onDelete: (item: RecentItem<T>) => void;
	empty?: string;
	/** Custom thumbnail, used when an item has no stored image. */
	renderThumb?: (item: RecentItem<T>) => React.ReactNode;
	meta?: (item: RecentItem<T>) => React.ReactNode;
	className?: string;
}

/** Shared grid of saved work (recordings, palettes, font projects). */
export function RecentItems<T>({
	items,
	onOpen,
	onDelete,
	empty = "Nothing saved yet.",
	renderThumb,
	meta,
	className,
}: RecentItemsProps<T>) {
	if (items.length === 0) {
		return <p className="text-muted-foreground text-sm">{empty}</p>;
	}
	return (
		<ul className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4", className)}>
			{items.map((item) => (
				<li key={item.id} className="group relative">
					<button
						type="button"
						onClick={() => onOpen(item)}
						className="hover:border-primary/60 flex w-full cursor-pointer flex-col overflow-hidden rounded-lg border text-left transition-colors"
					>
						<div className="bg-accent/50 flex aspect-video w-full items-center justify-center overflow-hidden">
							{item.thumbnail ? (
								// biome-ignore lint/performance/noImgElement: data URL thumbnail
								<img src={item.thumbnail} alt="" className="size-full object-cover" />
							) : (
								renderThumb?.(item)
							)}
						</div>
						<div className="flex flex-col gap-0.5 p-2">
							<span className="truncate text-sm font-medium">{item.name}</span>
							<span className="text-muted-foreground truncate text-xs">
								{meta?.(item) ??
									`${new Date(item.updatedAt).toLocaleString()}${item.size ? ` · ${formatBytes(item.size)}` : ""}`}
							</span>
						</div>
					</button>
					<Button
						variant="background"
						size="icon"
						aria-label={`Delete ${item.name}`}
						className="absolute top-1.5 right-1.5 opacity-0 shadow-sm group-hover:opacity-100 focus-visible:opacity-100"
						onClick={() => onDelete(item)}
					>
						<HugeiconsIcon icon={Delete02Icon} />
					</Button>
				</li>
			))}
		</ul>
	);
}

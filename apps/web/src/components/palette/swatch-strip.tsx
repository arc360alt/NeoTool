"use client";

import { useState } from "react";
import {
	Cancel01Icon,
	Copy01Icon,
	DragDropVerticalIcon,
	SquareLock02Icon,
	SquareUnlock02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { colorFamily, readableTextColor } from "@/lib/palette/color";
import { cn } from "@/utils/ui";
import { usePalette } from "./store";
import { copyText } from "./copy";

export function SwatchStrip() {
	const swatches = usePalette((s) => s.swatches);
	const selectedId = usePalette((s) => s.selectedId);
	const { select, toggleLock, remove, move } = usePalette.getState();
	const [dragIndex, setDragIndex] = useState<number | null>(null);
	const [overIndex, setOverIndex] = useState<number | null>(null);

	return (
		<div className="flex h-64 w-full overflow-hidden rounded-xl border md:h-80">
			{swatches.map((swatch, index) => {
				const text = readableTextColor(swatch.hex);
				const selected = swatch.id === selectedId;
				return (
					<div
						key={swatch.id}
						role="button"
						tabIndex={0}
						aria-pressed={selected}
						aria-label={`Swatch ${swatch.hex}`}
						draggable
						onDragStart={(event) => {
							setDragIndex(index);
							event.dataTransfer.effectAllowed = "move";
							event.dataTransfer.setData("text/plain", swatch.hex);
						}}
						onDragOver={(event) => {
							if (dragIndex === null) return;
							event.preventDefault();
							setOverIndex(index);
						}}
						onDrop={(event) => {
							event.preventDefault();
							if (dragIndex !== null) move(dragIndex, index);
							setDragIndex(null);
							setOverIndex(null);
						}}
						onDragEnd={() => {
							setDragIndex(null);
							setOverIndex(null);
						}}
						onClick={() => select(swatch.id)}
						onKeyDown={(event) => {
							if (event.key === "Enter") select(swatch.id);
						}}
						className={cn(
							"group relative flex min-w-0 flex-1 cursor-pointer flex-col items-center justify-end gap-2 pb-4 transition-[flex-grow] duration-200 outline-none",
							selected && "flex-[1.25]",
							overIndex === index && dragIndex !== index && "ring-4 ring-white/70 ring-inset",
							dragIndex === index && "opacity-60",
						)}
						style={{ background: swatch.hex, color: text }}
					>
						<div className="flex flex-col items-center gap-1 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
							<SwatchButton
								label={swatch.locked ? "Unlock colour" : "Lock colour"}
								onClick={() => toggleLock(swatch.id)}
								forceVisible={swatch.locked}
							>
								<HugeiconsIcon icon={swatch.locked ? SquareLock02Icon : SquareUnlock02Icon} />
							</SwatchButton>
							<SwatchButton label="Copy hex" onClick={() => copyText(swatch.hex)}>
								<HugeiconsIcon icon={Copy01Icon} />
							</SwatchButton>
							<SwatchButton label="Drag to reorder" onClick={() => {}}>
								<HugeiconsIcon icon={DragDropVerticalIcon} className="cursor-grab" />
							</SwatchButton>
							{swatches.length > 2 && (
								<SwatchButton label="Remove colour" onClick={() => remove(swatch.id)}>
									<HugeiconsIcon icon={Cancel01Icon} />
								</SwatchButton>
							)}
						</div>
						{swatch.locked && (
							<HugeiconsIcon icon={SquareLock02Icon} className="size-4 md:group-hover:hidden" />
						)}
						<div className="flex flex-col items-center px-1 text-center">
							<span className="font-mono text-sm font-semibold uppercase sm:text-base">
								{swatch.hex.slice(1)}
							</span>
							<span className="hidden truncate text-xs opacity-70 sm:block">
								{colorFamily(swatch.hex)}
							</span>
						</div>
						{selected && (
							<span
								className="absolute top-3 size-1.5 rounded-full"
								style={{ background: text }}
							/>
						)}
					</div>
				);
			})}
		</div>
	);
}

function SwatchButton({
	label,
	onClick,
	children,
	forceVisible,
}: {
	label: string;
	onClick: () => void;
	children: React.ReactNode;
	forceVisible?: boolean;
}) {
	return (
		<button
			type="button"
			title={label}
			aria-label={label}
			onClick={(event) => {
				event.stopPropagation();
				onClick();
			}}
			className={cn(
				"flex size-8 cursor-pointer items-center justify-center rounded-md hover:bg-black/10 [&_svg]:size-4",
				forceVisible && "bg-black/10",
			)}
		>
			{children}
		</button>
	);
}

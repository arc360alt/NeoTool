"use client";

import { useEffect, useState } from "react";
import { Upload01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { filesFromDataTransfer, pickFiles } from "@/lib/files";
import { cn } from "@/utils/ui";

interface DropZoneProps {
	accept?: string;
	multiple?: boolean;
	onFiles: (files: File[]) => void;
	title?: string;
	hint?: string;
	className?: string;
	compact?: boolean;
	/** Also accept files pasted anywhere on the page. */
	acceptPaste?: boolean;
	children?: React.ReactNode;
}

export function DropZone({
	accept,
	multiple = true,
	onFiles,
	title = "Drop files here",
	hint,
	className,
	compact = false,
	acceptPaste = false,
	children,
}: DropZoneProps) {
	const [dragging, setDragging] = useState(false);

	useEffect(() => {
		if (!acceptPaste) return;
		const onPaste = (event: ClipboardEvent) => {
			const target = event.target as HTMLElement | null;
			if (target?.closest("input, textarea, [contenteditable=true]")) return;
			const files = filesFromDataTransfer(event.clipboardData, accept);
			if (files.length) {
				event.preventDefault();
				onFiles(multiple ? files : files.slice(0, 1));
			}
		};
		window.addEventListener("paste", onPaste);
		return () => window.removeEventListener("paste", onPaste);
	}, [acceptPaste, accept, multiple, onFiles]);

	const choose = async () => {
		const files = await pickFiles({ accept, multiple });
		if (files.length) onFiles(files);
	};

	return (
		<div
			onDragOver={(event) => {
				event.preventDefault();
				setDragging(true);
			}}
			onDragLeave={(event) => {
				if (!event.currentTarget.contains(event.relatedTarget as Node)) {
					setDragging(false);
				}
			}}
			onDrop={(event) => {
				event.preventDefault();
				setDragging(false);
				const files = filesFromDataTransfer(event.dataTransfer, accept);
				if (files.length) onFiles(multiple ? files : files.slice(0, 1));
			}}
			className={cn(
				"flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed text-center transition-colors",
				compact ? "p-4" : "p-10",
				dragging ? "border-primary bg-primary/5" : "bg-accent/30",
				className,
			)}
		>
			{!compact && (
				<div className="bg-secondary border-secondary-border text-secondary-foreground flex size-11 items-center justify-center rounded-lg border">
					<HugeiconsIcon icon={Upload01Icon} className="size-5" />
				</div>
			)}
			<div className="flex flex-col gap-1">
				<p className="font-medium">{title}</p>
				{hint && <p className="text-muted-foreground text-sm">{hint}</p>}
			</div>
			<div className="flex flex-wrap justify-center gap-2">
				<Button variant="outline" onClick={choose}>
					Choose {multiple ? "files" : "a file"}
				</Button>
				{children}
			</div>
		</div>
	);
}

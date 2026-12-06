"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { rgbToHex } from "@/lib/palette/color";
import { extractColors } from "@/lib/palette/extract";
import { mulberry32 } from "@/lib/palette/random";
import { cn } from "@/utils/ui";
import { usePalette } from "./store";

/**
 * Shows an image, suggests dominant colours, and lets you click the image to
 * replace the highlighted colour.
 */
export function ImagePickerDialog({ file, onClose }: { file: File | null; onClose: () => void }) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const count = usePalette((s) => s.swatches.length);
	const [colors, setColors] = useState<string[]>([]);
	const [active, setActive] = useState(0);

	useEffect(() => {
		if (!file) return;
		let cancelled = false;
		(async () => {
			const bitmap = await createImageBitmap(file);
			const canvas = canvasRef.current;
			if (cancelled || !canvas) return;
			const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
			canvas.width = Math.round(bitmap.width * scale);
			canvas.height = Math.round(bitmap.height * scale);
			const ctx = canvas.getContext("2d", { willReadFrequently: true });
			if (!ctx) return;
			ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
			bitmap.close();
			const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
			setColors(extractColors({ data, count, rng: mulberry32(7) }));
			setActive(0);
		})().catch(() => setColors([]));
		return () => {
			cancelled = true;
		};
	}, [file, count]);

	const sample = (event: React.PointerEvent<HTMLCanvasElement>) => {
		const canvas = canvasRef.current;
		const ctx = canvas?.getContext("2d", { willReadFrequently: true });
		if (!canvas || !ctx) return;
		const rect = canvas.getBoundingClientRect();
		const x = Math.floor(((event.clientX - rect.left) / rect.width) * canvas.width);
		const y = Math.floor(((event.clientY - rect.top) / rect.height) * canvas.height);
		const [r, g, b] = ctx.getImageData(x, y, 1, 1).data;
		const hex = rgbToHex({ r, g, b });
		setColors((prev) => prev.map((c, i) => (i === active ? hex : c)));
		setActive((a) => (a + 1) % Math.max(1, colors.length));
	};

	return (
		<Dialog open={!!file} onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="max-w-2xl">
				<DialogHeader>
					<DialogTitle>Pick colours from an image</DialogTitle>
					<DialogDescription>Click the image to replace the highlighted colour.</DialogDescription>
				</DialogHeader>
				<DialogBody className="flex flex-col gap-4">
					<canvas ref={canvasRef} onPointerDown={sample} className="max-h-[50vh] w-full cursor-crosshair rounded-md border object-contain" />
					<div className="flex h-12 overflow-hidden rounded-lg border">
						{colors.map((hex, i) => (
							<button
								// biome-ignore lint/suspicious/noArrayIndexKey: slots are positional
								key={i}
								type="button"
								aria-label={`Slot ${i + 1}: ${hex}`}
								onClick={() => setActive(i)}
								className={cn("flex-1 cursor-pointer", i === active && "ring-4 ring-white ring-inset")}
								style={{ background: hex }}
							/>
						))}
					</div>
				</DialogBody>
				<DialogFooter>
					<Button variant="ghost" onClick={onClose}>
						Cancel
					</Button>
					<Button
						disabled={colors.length === 0}
						onClick={() => {
							usePalette.getState().setColors(colors);
							onClose();
						}}
					>
						Use these colours
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

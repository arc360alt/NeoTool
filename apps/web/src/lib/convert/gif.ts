/** Animated GIF output: frames decoded with mediabunny, encoded with gifenc. */
import type { VideoPlan } from "./options";
import type { ProgressFn } from "./media";

export async function convertToGif({
	file,
	plan,
	onProgress,
	signal,
}: {
	file: File;
	plan: VideoPlan;
	onProgress: ProgressFn;
	signal: AbortSignal;
}): Promise<Blob> {
	const [{ Input, ALL_FORMATS, BlobSource, CanvasSink }, { GIFEncoder, quantize, applyPalette }] = await Promise.all([
		import("mediabunny"),
		import("gifenc"),
	]);
	const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
	try {
		const track = await input.getPrimaryVideoTrack();
		if (!track) throw new Error("No video track to turn into a GIF");
		const sink = new CanvasSink(track, { width: plan.width, height: plan.height, fit: "fill", poolSize: 2 });
		const step = 1 / plan.fps;
		const timestamps: number[] = [];
		for (let t = plan.trimStart; t < plan.trimEnd; t += step) timestamps.push(t);
		const gif = GIFEncoder();
		const delay = Math.round(1000 / plan.fps);
		let done = 0;
		for await (const wrapped of sink.canvasesAtTimestamps(timestamps)) {
			signal.throwIfAborted();
			if (!wrapped) continue;
			const ctx = wrapped.canvas.getContext("2d", { willReadFrequently: true }) as
				| CanvasRenderingContext2D
				| OffscreenCanvasRenderingContext2D
				| null;
			if (!ctx) continue;
			const { data } = ctx.getImageData(0, 0, plan.width, plan.height);
			const palette = quantize(data, 256);
			gif.writeFrame(applyPalette(data, palette), plan.width, plan.height, { palette, delay });
			done++;
			onProgress(done / timestamps.length);
			// Let the UI breathe between frames.
			if (done % 5 === 0) await new Promise((r) => setTimeout(r, 0));
		}
		gif.finish();
		return new Blob([gif.bytes() as BlobPart], { type: "image/gif" });
	} finally {
		input.dispose();
	}
}

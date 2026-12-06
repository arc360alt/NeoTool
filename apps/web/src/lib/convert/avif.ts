/**
 * Single-threaded jSquash AVIF encoder.
 *
 * Don't import `@jsquash/avif` itself: its entry point can load a
 * multi-threaded build whose worker spawns copies of itself, and that
 * self-referencing chunk makes Turbopack production builds hang forever.
 * The threaded build also needs cross-origin isolation (COOP/COEP), which
 * this site doesn't enable, so it never helped here anyway.
 */
import moduleFactory, { type AVIFModule } from "@jsquash/avif/codec/enc/avif_enc.js";
import { defaultOptions, type EncodeOptions } from "@jsquash/avif/meta.js";
import { initEmscriptenModule } from "@jsquash/avif/utils.js";

let modulePromise: Promise<AVIFModule> | null = null;

export async function encodeAvif(image: ImageData, options: Partial<EncodeOptions> = {}): Promise<ArrayBuffer> {
	if (!modulePromise) {
		modulePromise = Promise.resolve(initEmscriptenModule(moduleFactory)).catch((error) => {
			modulePromise = null;
			throw error;
		});
	}
	const module = await modulePromise;
	const output = module.encode(new Uint8Array(image.data.buffer), image.width, image.height, {
		...defaultOptions,
		...options,
		bitDepth: 8,
	});
	if (!output) throw new Error("AVIF encoding failed");
	return output.buffer as ArrayBuffer;
}

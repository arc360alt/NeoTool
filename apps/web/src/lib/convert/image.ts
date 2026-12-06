/**
 * Image conversion: decode with createImageBitmap (HEIC via a lazily loaded
 * decoder), resize on a canvas, and encode with the browser's encoder. When
 * the browser can't encode WebP or AVIF, a WASM encoder (jSquash) is loaded.
 * Re-encoding through a canvas drops all EXIF/XMP metadata.
 */
import { isHeic, OUTPUT_FORMATS } from "./formats";
import { fitSize, type ConvertSettings } from "./options";

export type ImageInfo = { width: number; height: number };

async function decode(file: File): Promise<ImageBitmap> {
	let source: Blob = file;
	if (isHeic(file)) {
		try {
			return await createImageBitmap(file); // Safari decodes HEIC natively.
		} catch {
			const { default: heic2any } = await import("heic2any");
			const out = await heic2any({ blob: file, toType: "image/png" });
			source = Array.isArray(out) ? out[0] : out;
		}
	}
	return createImageBitmap(source, { imageOrientation: "from-image" });
}

export async function readImageInfo(file: File): Promise<ImageInfo> {
	const bitmap = await decode(file);
	const info = { width: bitmap.width, height: bitmap.height };
	bitmap.close();
	return info;
}

const nativeSupport = new Map<string, boolean>();

/** Whether canvas.toBlob can produce this MIME type (browsers silently fall back to PNG). */
async function canEncodeNatively(mime: string): Promise<boolean> {
	const cached = nativeSupport.get(mime);
	if (cached !== undefined) return cached;
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = 2;
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.8));
	const ok = blob?.type === mime;
	nativeSupport.set(mime, ok);
	return ok;
}

export async function convertImage(
	file: File,
	settings: ConvertSettings,
	signal?: AbortSignal,
): Promise<Blob> {
	const format = OUTPUT_FORMATS[settings.format];
	if (format.kind !== "image") throw new Error(`${format.label} is not an image format`);
	const bitmap = await decode(file);
	signal?.throwIfAborted();
	const size = fitSize({
		width: bitmap.width,
		height: bitmap.height,
		maxWidth: settings.maxWidth,
		maxHeight: settings.maxHeight,
	});
	const canvas = document.createElement("canvas");
	canvas.width = size.width;
	canvas.height = size.height;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas is not available");
	if (settings.format === "jpeg") {
		// JPEG has no alpha: flatten onto white instead of black.
		ctx.fillStyle = "#ffffff";
		ctx.fillRect(0, 0, size.width, size.height);
	}
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = "high";
	ctx.drawImage(bitmap, 0, 0, size.width, size.height);
	bitmap.close();
	signal?.throwIfAborted();

	if (await canEncodeNatively(format.mime)) {
		const blob = await new Promise<Blob | null>((resolve) =>
			canvas.toBlob(resolve, format.mime, format.lossy ? settings.quality : undefined),
		);
		if (blob) return blob;
	}

	const pixels = ctx.getImageData(0, 0, size.width, size.height);
	const quality = Math.round(settings.quality * 100);
	if (settings.format === "webp") {
		const { encode } = await import("@jsquash/webp");
		const buffer = await encode(pixels, { quality });
		return new Blob([buffer], { type: format.mime });
	}
	if (settings.format === "avif") {
		const { encodeAvif } = await import("./avif");
		// jSquash's AVIF quality is 0–100 like the others; speed 6 keeps it usable.
		const buffer = await encodeAvif(pixels, { quality, speed: 6 });
		return new Blob([buffer], { type: format.mime });
	}
	throw new Error(`This browser can't encode ${format.label}`);
}

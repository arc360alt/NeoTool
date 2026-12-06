/** Input detection and output formats for the Converter. */

export type MediaKind = "image" | "video" | "audio";

export type OutputFormat =
	| "png"
	| "jpeg"
	| "webp"
	| "avif"
	| "mp4"
	| "webm"
	| "gif"
	| "mp3"
	| "wav"
	| "ogg";

export const OUTPUT_FORMATS: Record<
	OutputFormat,
	{ label: string; ext: string; mime: string; kind: MediaKind; lossy: boolean }
> = {
	png: { label: "PNG", ext: "png", mime: "image/png", kind: "image", lossy: false },
	jpeg: { label: "JPEG", ext: "jpg", mime: "image/jpeg", kind: "image", lossy: true },
	webp: { label: "WebP", ext: "webp", mime: "image/webp", kind: "image", lossy: true },
	avif: { label: "AVIF", ext: "avif", mime: "image/avif", kind: "image", lossy: true },
	mp4: { label: "MP4", ext: "mp4", mime: "video/mp4", kind: "video", lossy: true },
	webm: { label: "WebM", ext: "webm", mime: "video/webm", kind: "video", lossy: true },
	gif: { label: "GIF", ext: "gif", mime: "image/gif", kind: "video", lossy: true },
	mp3: { label: "MP3", ext: "mp3", mime: "audio/mpeg", kind: "audio", lossy: true },
	wav: { label: "WAV", ext: "wav", mime: "audio/wav", kind: "audio", lossy: false },
	ogg: { label: "Ogg (Opus)", ext: "ogg", mime: "audio/ogg", kind: "audio", lossy: true },
};

const IMAGE_EXT = /\.(png|jpe?g|webp|avif|gif|bmp|heic|heif|tiff?|svg|ico)$/i;
const VIDEO_EXT = /\.(mp4|m4v|webm|mov|mkv|avi|ogv|3gp|ts|mts|m2ts|flv|wmv)$/i;
const AUDIO_EXT = /\.(mp3|wav|ogg|oga|opus|m4a|aac|flac|weba|aiff?|wma)$/i;

export function detectKind(file: { name: string; type: string }): MediaKind | null {
	const type = file.type.toLowerCase();
	if (type.startsWith("image/")) return "image";
	if (type.startsWith("video/")) return "video";
	if (type.startsWith("audio/")) return "audio";
	if (IMAGE_EXT.test(file.name)) return "image";
	if (VIDEO_EXT.test(file.name)) return "video";
	if (AUDIO_EXT.test(file.name)) return "audio";
	return null;
}

export function isHeic(file: { name: string; type: string }): boolean {
	return /image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
}

/** Output formats that make sense for an input of this kind. */
export function outputsFor(kind: MediaKind): OutputFormat[] {
	switch (kind) {
		case "image":
			return ["webp", "jpeg", "png", "avif"];
		case "video":
			return ["mp4", "webm", "gif", "mp3", "wav", "ogg"];
		case "audio":
			return ["mp3", "wav", "ogg"];
	}
}

export const ACCEPT_ALL = "image/*,video/*,audio/*,.heic,.heif,.mov,.mkv,.m4a,.flac,.opus";

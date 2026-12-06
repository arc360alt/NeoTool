/** MediaRecorder container/codec choice. */

export type RecordingFormat = { id: string; label: string; mime: string; ext: string };

const VIDEO_CANDIDATES: RecordingFormat[] = [
	{ id: "webm-vp9", label: "WebM (VP9 + Opus)", mime: "video/webm;codecs=vp9,opus", ext: "webm" },
	{ id: "mp4-avc", label: "MP4 (H.264 + AAC)", mime: "video/mp4;codecs=avc1.42E01F,mp4a.40.2", ext: "mp4" },
	{ id: "mp4", label: "MP4", mime: "video/mp4", ext: "mp4" },
	{ id: "webm-vp8", label: "WebM (VP8 + Opus)", mime: "video/webm;codecs=vp8,opus", ext: "webm" },
	{ id: "webm", label: "WebM", mime: "video/webm", ext: "webm" },
];

const AUDIO_CANDIDATES: RecordingFormat[] = [
	{ id: "webm-opus", label: "WebM (Opus)", mime: "audio/webm;codecs=opus", ext: "webm" },
	{ id: "mp4-aac", label: "M4A (AAC)", mime: "audio/mp4", ext: "m4a" },
	{ id: "ogg-opus", label: "Ogg (Opus)", mime: "audio/ogg;codecs=opus", ext: "ogg" },
];

/** Supported formats, best first. `isSupported` is injectable for tests. */
export function supportedFormats(
	kind: "video" | "audio",
	isSupported: (mime: string) => boolean = (mime) =>
		typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(mime),
): RecordingFormat[] {
	const candidates = kind === "video" ? VIDEO_CANDIDATES : AUDIO_CANDIDATES;
	const supported = candidates.filter((format) => isSupported(format.mime));
	// Keep one entry per container so the menu stays short.
	const seen = new Set<string>();
	return supported.filter((format) => {
		if (seen.has(format.ext)) return false;
		seen.add(format.ext);
		return true;
	});
}

/** A bitrate that keeps screen text sharp without huge files. */
export function recordingBitrate(width: number, height: number, fps: number): number {
	return Math.round(Math.min(16_000_000, Math.max(2_500_000, width * height * fps * 0.12)));
}

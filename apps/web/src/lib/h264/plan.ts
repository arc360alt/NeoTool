/**
 * H.264 for NeoCut: decides what happens to each file and builds the
 * ffmpeg.wasm fallback command. Pure functions only, so they can be unit-tested.
 *
 * NeoCut only decodes H.264 (AVC) video, so the output is always an MP4 with
 * H.264 video (8-bit 4:2:0, High profile) and AAC audio. Streams that are
 * already H.264 / AAC are copied instead of re-encoded whenever possible.
 */

export type H264Quality = "high" | "balanced" | "small";

export type H264Settings = {
	quality: H264Quality;
	/** Short-edge limit in pixels (1080 = "1080p", also for portrait clips); 0 = keep. */
	maxShortEdge: number;
};

export const DEFAULT_H264_SETTINGS: H264Settings = { quality: "high", maxShortEdge: 0 };

export const QUALITY_OPTIONS: { id: H264Quality; label: string; hint: string }[] = [
	{ id: "high", label: "High", hint: "Close to the original. Bigger files." },
	{ id: "balanced", label: "Balanced", hint: "Good quality at a smaller size." },
	{ id: "small", label: "Smaller", hint: "Smallest files, some softness." },
];

export const RESOLUTION_OPTIONS: { value: number; label: string }[] = [
	{ value: 0, label: "Keep original" },
	{ value: 2160, label: "4K (2160p)" },
	{ value: 1440, label: "1440p" },
	{ value: 1080, label: "1080p" },
	{ value: 720, label: "720p" },
];

/** x264 CRF per quality level, for the ffmpeg fallback. */
export const CRF: Record<H264Quality, number> = { high: 18, balanced: 21, small: 25 };

/** AAC bitrate used whenever audio has to be re-encoded. */
export const AUDIO_BITRATE = 192_000;

/**
 * Seconds between key frames when re-encoding. Short GOPs make scrubbing and
 * cutting in an editor much snappier, at a small size cost.
 */
export const KEYFRAME_SECONDS = 1;

export type SourceInfo = {
	width: number;
	height: number;
	videoCodec: string | null;
	audioCodec: string | null;
	hasAudio: boolean;
};

export type H264Plan = {
	/** The source video is already H.264 and needs no resize: copy its packets. */
	copyVideo: boolean;
	/** The source audio is already AAC: copy it. */
	copyAudio: boolean;
	/** Output size; 0×0 when the source size is unknown (ffmpeg decides). */
	width: number;
	height: number;
	resize: boolean;
};

/** A friendly name for a mediabunny codec id. */
export function codecLabel(codec: string | null): string {
	switch (codec) {
		case "avc":
			return "H.264";
		case "hevc":
			return "H.265 (HEVC)";
		case "vp8":
			return "VP8";
		case "vp9":
			return "VP9";
		case "av1":
			return "AV1";
		case "aac":
			return "AAC";
		case null:
			return "unknown";
		default:
			return codec.toUpperCase();
	}
}

/** Scales so the short edge is at most `maxShortEdge`, keeping even sizes. */
export function fitShortEdge({
	width,
	height,
	maxShortEdge,
}: {
	width: number;
	height: number;
	maxShortEdge: number;
}): { width: number; height: number; resized: boolean } {
	const short = Math.min(width, height);
	const scale = maxShortEdge > 0 && short > maxShortEdge ? maxShortEdge / short : 1;
	const even = (n: number) => Math.max(2, Math.round(n * scale) - (Math.round(n * scale) % 2));
	const w = even(width);
	const h = even(height);
	// Rounding odd sizes to even doesn't count: copied H.264 keeps its own size.
	return { width: w, height: h, resized: scale < 1 };
}

export function planH264({ settings, source }: { settings: H264Settings; source: SourceInfo | null }): H264Plan {
	const known = !!source && source.width > 0 && source.height > 0;
	const size = known
		? fitShortEdge({ width: source.width, height: source.height, maxShortEdge: settings.maxShortEdge })
		: { width: 0, height: 0, resized: settings.maxShortEdge > 0 };
	return {
		copyVideo: known && source.videoCodec === "avc" && !size.resized,
		copyAudio: !!source && source.hasAudio && source.audioCodec === "aac",
		width: size.width,
		height: size.height,
		resize: size.resized,
	};
}

/** Whether the file is already what NeoCut wants (H.264 video, AAC or no audio). */
export function isAlreadyH264(source: SourceInfo | null): boolean {
	return !!source && source.videoCodec === "avc" && (!source.hasAudio || source.audioCodec === "aac");
}

/** `clip.mov` → `clip-h264.mp4`. */
export function outputName(name: string): string {
	const dot = name.lastIndexOf(".");
	const base = dot > 0 ? name.slice(0, dot) : name;
	return `${base}-h264.mp4`;
}

const VIDEO_EXT = /\.(mp4|m4v|mov|mkv|webm|avi|3gp|ts|mts|m2ts|flv|wmv|hevc|h265|265)$/i;

export function isVideoFile(file: { name: string; type: string }): boolean {
	return file.type.toLowerCase().startsWith("video/") || VIDEO_EXT.test(file.name);
}

export const ACCEPT_VIDEO = "video/*,.mov,.mkv,.m4v,.mts,.m2ts,.ts,.hevc,.h265,.265";

/** ffmpeg.wasm arguments producing an H.264 + AAC MP4. */
export function ffmpegH264Args({
	input,
	output,
	settings,
	plan,
}: {
	input: string;
	output: string;
	settings: H264Settings;
	plan: H264Plan;
}): string[] {
	const args = ["-i", input, "-map", "0:v:0", "-map", "0:a:0?"];

	if (plan.copyVideo) {
		args.push("-c:v", "copy");
	} else {
		let scale: string;
		if (plan.width > 0 && plan.height > 0) {
			scale = `scale=${plan.width}:${plan.height}:flags=lanczos`;
		} else if (settings.maxShortEdge > 0) {
			// Unknown source size: cap the short edge inside ffmpeg.
			const m = settings.maxShortEdge;
			scale = `scale='if(gte(iw,ih),-2,min(iw,${m}))':'if(gte(iw,ih),min(ih,${m}),-2)':flags=lanczos`;
		} else {
			scale = "scale=trunc(iw/2)*2:trunc(ih/2)*2";
		}
		args.push(
			"-vf",
			scale,
			"-c:v",
			"libx264",
			"-preset",
			"veryfast",
			"-crf",
			String(CRF[settings.quality]),
			"-profile:v",
			"high",
			"-pix_fmt",
			"yuv420p",
			"-force_key_frames",
			`expr:gte(t,n_forced*${KEYFRAME_SECONDS})`,
		);
	}

	if (plan.copyAudio) {
		args.push("-c:a", "copy");
	} else {
		args.push("-c:a", "aac", "-b:a", `${Math.round(AUDIO_BITRATE / 1000)}k`);
	}

	args.push("-movflags", "+faststart", "-y", output);
	return args;
}

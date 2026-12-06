/**
 * Presets and the mapping from user-facing settings to concrete encoder
 * options. Pure functions only, so they can be unit-tested.
 */
import { OUTPUT_FORMATS, outputsFor, type MediaKind, type OutputFormat } from "./formats";

export type PresetId = "custom" | "discord" | "web-mp4" | "audio-mp3" | "shrink-images";

export type ConvertSettings = {
	format: OutputFormat;
	/** 0–1, for lossy image formats. */
	quality: number;
	/** Longest-edge limits in pixels; 0 = keep. */
	maxWidth: number;
	maxHeight: number;
	/** Seconds; null = from the start / to the end. */
	trimStart: number | null;
	trimEnd: number | null;
	/** Frames per second; 0 = keep. */
	fps: number;
	/** Bits per second cap for video; 0 = automatic. */
	videoBitrate: number;
	/** Bits per second for audio; 0 = automatic. */
	audioBitrate: number;
	/** Target size in bytes; when set, video bitrate is derived from it. */
	targetBytes: number;
	removeAudio: boolean;
};

export const DEFAULT_SETTINGS: ConvertSettings = {
	format: "mp4",
	quality: 0.82,
	maxWidth: 0,
	maxHeight: 0,
	trimStart: null,
	trimEnd: null,
	fps: 0,
	videoBitrate: 0,
	audioBitrate: 0,
	targetBytes: 0,
	removeAudio: false,
};

export type Preset = {
	id: PresetId;
	label: string;
	description: string;
	/** Settings per input kind; a kind missing here can't use the preset. */
	settings: Partial<Record<MediaKind, Partial<ConvertSettings>>>;
};

export const DISCORD_LIMIT_BYTES = 10 * 1000 * 1000;

export const PRESETS: Preset[] = [
	{
		id: "custom",
		label: "Custom",
		description: "Choose the format and settings yourself.",
		settings: { image: {}, video: {}, audio: {} },
	},
	{
		id: "discord",
		label: "Compress for Discord (<10 MB)",
		description: "MP4 sized to fit Discord's 10 MB upload limit.",
		settings: {
			video: { format: "mp4", targetBytes: DISCORD_LIMIT_BYTES * 0.95, audioBitrate: 96_000, fps: 30 },
			image: { format: "webp", quality: 0.85, maxWidth: 4096, maxHeight: 4096 },
			audio: { format: "mp3", audioBitrate: 128_000 },
		},
	},
	{
		id: "web-mp4",
		label: "Web-optimised MP4",
		description: "H.264 MP4 up to 1080p at 30 fps with fast start.",
		settings: {
			video: { format: "mp4", maxWidth: 1920, maxHeight: 1080, fps: 30, audioBitrate: 128_000 },
		},
	},
	{
		id: "audio-mp3",
		label: "Audio only (MP3)",
		description: "Extract the audio track as a 192 kbps MP3.",
		settings: {
			video: { format: "mp3", audioBitrate: 192_000 },
			audio: { format: "mp3", audioBitrate: 192_000 },
		},
	},
	{
		id: "shrink-images",
		label: "Shrink images",
		description: "WebP at 80% quality, at most 2048 px on the longest side.",
		settings: {
			image: { format: "webp", quality: 0.8, maxWidth: 2048, maxHeight: 2048 },
		},
	},
];

export function presetsFor(kind: MediaKind): Preset[] {
	return PRESETS.filter((preset) => preset.settings[kind]);
}

/** The settings a new file of this kind starts with under a preset. */
export function settingsForPreset(presetId: PresetId, kind: MediaKind): ConvertSettings {
	const preset = PRESETS.find((p) => p.id === presetId);
	const fallbackFormat = outputsFor(kind)[0];
	const base: ConvertSettings = { ...DEFAULT_SETTINGS, format: fallbackFormat };
	const overrides = preset?.settings[kind];
	if (!overrides) return base;
	return { ...base, ...overrides };
}

/** Scales `width`×`height` down to fit the limits (0 = no limit), keeping even sizes for video. */
export function fitSize({
	width,
	height,
	maxWidth,
	maxHeight,
	even = false,
}: {
	width: number;
	height: number;
	maxWidth: number;
	maxHeight: number;
	even?: boolean;
}): { width: number; height: number } {
	let scale = 1;
	if (maxWidth > 0 && width > maxWidth) scale = Math.min(scale, maxWidth / width);
	if (maxHeight > 0 && height > maxHeight) scale = Math.min(scale, maxHeight / height);
	let w = Math.max(1, Math.round(width * scale));
	let h = Math.max(1, Math.round(height * scale));
	if (even) {
		w = Math.max(2, w - (w % 2));
		h = Math.max(2, h - (h % 2));
	}
	return { width: w, height: h };
}

export function clipDuration(settings: Pick<ConvertSettings, "trimStart" | "trimEnd">, duration: number): number {
	const start = Math.max(0, settings.trimStart ?? 0);
	const end = Math.min(duration, settings.trimEnd ?? duration);
	return Math.max(0, end - start);
}

/**
 * Video bitrate that makes a clip of `duration` seconds land under
 * `targetBytes`, after audio and ~3% container overhead. Floors at 100 kbps.
 */
export function bitrateForTargetSize({
	targetBytes,
	duration,
	audioBitrate,
}: {
	targetBytes: number;
	duration: number;
	audioBitrate: number;
}): number {
	if (duration <= 0) return 2_000_000;
	const totalBits = targetBytes * 8 * 0.97;
	const video = totalBits / duration - audioBitrate;
	return Math.max(100_000, Math.floor(video));
}

/** A resolution cap that suits a bitrate, so low budgets don't look blocky. */
export function maxHeightForBitrate(bitrate: number): number {
	if (bitrate < 400_000) return 360;
	if (bitrate < 900_000) return 480;
	if (bitrate < 2_500_000) return 720;
	return 1080;
}

/** A reasonable automatic H.264/VP9 bitrate for a frame size and rate. */
export function autoVideoBitrate({ width, height, fps }: { width: number; height: number; fps: number }): number {
	// ~0.1 bits per pixel per frame, clamped.
	return Math.round(Math.min(12_000_000, Math.max(300_000, width * height * fps * 0.1)));
}

export type VideoPlan = {
	width: number;
	height: number;
	fps: number;
	videoBitrate: number;
	audioBitrate: number;
	trimStart: number;
	trimEnd: number;
	discardVideo: boolean;
	discardAudio: boolean;
};

/** Resolves settings + source info into the exact values the encoder gets. */
export function planVideo({
	settings,
	source,
}: {
	settings: ConvertSettings;
	source: { width: number; height: number; fps: number; duration: number; hasAudio: boolean };
}): VideoPlan {
	const format = OUTPUT_FORMATS[settings.format];
	const audioOnly = format.kind === "audio";
	const trimStart = Math.max(0, settings.trimStart ?? 0);
	const trimEnd = Math.min(source.duration, settings.trimEnd ?? source.duration);
	const duration = Math.max(0.1, trimEnd - trimStart);
	const durationKnown = Number.isFinite(duration);
	// 0 means "keep the source rate" (only when the source rate is unknown).
	const fps = settings.fps > 0 ? Math.min(settings.fps, source.fps || settings.fps) : source.fps || 0;
	const audioBitrate = settings.audioBitrate || (settings.format === "mp3" ? 192_000 : 128_000);
	const discardAudio = settings.removeAudio || !source.hasAudio || settings.format === "gif";

	let maxW = settings.maxWidth;
	let maxH = settings.maxHeight;
	let videoBitrate = settings.videoBitrate;

	if (settings.targetBytes > 0 && !audioOnly && durationKnown) {
		const fromSize = bitrateForTargetSize({
			targetBytes: settings.targetBytes,
			duration,
			audioBitrate: discardAudio ? 0 : audioBitrate,
		});
		videoBitrate = videoBitrate > 0 ? Math.min(videoBitrate, fromSize) : fromSize;
		const capH = maxHeightForBitrate(videoBitrate);
		// Cap the short edge so portrait clips are limited the same way.
		if (source.height >= source.width) {
			maxW = maxW > 0 ? Math.min(maxW, capH) : capH;
		} else {
			maxH = maxH > 0 ? Math.min(maxH, capH) : capH;
		}
	}

	if (settings.format === "gif") {
		maxW = maxW > 0 ? Math.min(maxW, 480) : 480;
		maxH = maxH > 0 ? Math.min(maxH, 480) : 480;
	}

	const gifFps = settings.format === "gif" ? Math.min(fps || 12, settings.fps > 0 ? settings.fps : 12) : fps;
	// Unknown source size (the ffmpeg fallback couldn't probe it): let ffmpeg
	// keep the size and pick quality itself.
	const known = source.width > 0 && source.height > 0;
	const size = known
		? fitSize({ width: source.width, height: source.height, maxWidth: maxW, maxHeight: maxH, even: true })
		: { width: 0, height: 0 };
	if (videoBitrate <= 0 && known) videoBitrate = autoVideoBitrate({ ...size, fps: gifFps || 30 });

	return {
		...size,
		fps: gifFps,
		videoBitrate,
		audioBitrate,
		trimStart,
		trimEnd,
		discardVideo: audioOnly,
		discardAudio: audioOnly ? false : discardAudio,
	};
}

/**
 * ffmpeg arguments for the WebAssembly fallback. Used only when WebCodecs
 * can't decode the input.
 */
export function ffmpegArgs({
	input,
	output,
	settings,
	plan,
}: {
	input: string;
	output: string;
	settings: ConvertSettings;
	plan: VideoPlan;
}): string[] {
	const args: string[] = [];
	if (plan.trimStart > 0) args.push("-ss", plan.trimStart.toFixed(3));
	args.push("-i", input);
	if (Number.isFinite(plan.trimEnd) && plan.trimEnd > plan.trimStart) {
		args.push("-t", (plan.trimEnd - plan.trimStart).toFixed(3));
	}
	const kbps = (bits: number) => `${Math.round(bits / 1000)}k`;

	if (plan.discardVideo) {
		args.push("-vn");
	} else {
		const filters: string[] = [];
		if (plan.fps > 0) filters.push(`fps=${plan.fps}`);
		filters.push(plan.width > 0 ? `scale=${plan.width}:${plan.height}:flags=lanczos` : "scale=trunc(iw/2)*2:trunc(ih/2)*2");
		if (settings.format === "gif") {
			args.push(
				"-vf",
				`${filters.join(",")},split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`,
			);
		} else {
			args.push("-vf", filters.join(","));
			if (settings.format === "mp4") {
				args.push("-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-movflags", "+faststart");
			} else {
				args.push("-c:v", "libvpx-vp9", "-deadline", "realtime", "-cpu-used", "8", "-row-mt", "1");
			}
			if (plan.videoBitrate > 0) {
				args.push("-b:v", kbps(plan.videoBitrate), "-maxrate", kbps(plan.videoBitrate * 1.5), "-bufsize", kbps(plan.videoBitrate * 2));
			} else {
				args.push("-crf", settings.format === "mp4" ? "26" : "34", ...(settings.format === "webm" ? ["-b:v", "0"] : []));
			}
		}
	}

	if (plan.discardAudio) {
		args.push("-an");
	} else {
		const codec: Record<string, string[]> = {
			mp4: ["-c:a", "aac"],
			webm: ["-c:a", "libopus"],
			mp3: ["-c:a", "libmp3lame"],
			wav: ["-c:a", "pcm_s16le"],
			ogg: ["-c:a", "libopus"],
		};
		args.push(...(codec[settings.format] ?? []));
		if (settings.format !== "wav") args.push("-b:a", kbps(plan.audioBitrate));
	}
	args.push("-map_metadata", "-1", "-y", output);
	return args;
}

/**
 * Video and audio conversion with mediabunny (WebCodecs), as NeoCut does.
 * Formats the browser can't decode fall back to ffmpeg.wasm (see ffmpeg.ts).
 */
import type { AudioCodec, ConversionAudioOptions, ConversionVideoOptions, OutputFormat as MbOutputFormat, VideoCodec } from "mediabunny";
import { OUTPUT_FORMATS } from "./formats";
import { planVideo, type ConvertSettings, type VideoPlan } from "./options";

export type MediaInfo = {
	duration: number;
	hasVideo: boolean;
	hasAudio: boolean;
	width: number;
	height: number;
	fps: number;
	videoCodec: string | null;
	audioCodec: string | null;
	/** Whether WebCodecs can decode every primary track. */
	decodable: boolean;
};

export type ProgressFn = (progress: number) => void;

const mb = () => import("mediabunny");

export async function readMediaInfo(file: File): Promise<MediaInfo | null> {
	const { Input, ALL_FORMATS, BlobSource } = await mb();
	const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
	try {
		const [video, audio] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()]);
		if (!video && !audio) return null;
		const duration = await input.computeDuration();
		const fps = video ? (await video.computePacketStats(60)).averagePacketRate : 0;
		const [videoOk, audioOk] = await Promise.all([
			video ? video.canDecode() : true,
			audio ? audio.canDecode() : true,
		]);
		return {
			duration,
			hasVideo: !!video,
			hasAudio: !!audio,
			width: video?.displayWidth ?? 0,
			height: video?.displayHeight ?? 0,
			fps: Math.round(fps * 100) / 100,
			videoCodec: video?.codec ?? null,
			audioCodec: audio?.codec ?? null,
			decodable: videoOk && audioOk,
		};
	} catch {
		return null;
	} finally {
		input.dispose();
	}
}

/** Registers WASM encoders for codecs the browser lacks (MP3 always, AAC on Firefox). */
async function ensureEncoder(codec: AudioCodec) {
	const { canEncodeAudio } = await mb();
	if (await canEncodeAudio(codec)) return;
	if (codec === "mp3") {
		const { registerMp3Encoder } = await import("@mediabunny/mp3-encoder");
		registerMp3Encoder();
	} else if (codec === "aac") {
		const { registerAacEncoder } = await import("@mediabunny/aac-encoder");
		registerAacEncoder();
	}
}

const registered = new Set<AudioCodec>();
export async function ensureEncoderOnce(codec: AudioCodec) {
	if (registered.has(codec)) return;
	await ensureEncoder(codec);
	registered.add(codec);
}

export class NeedsFallbackError extends Error {}

export async function convertMedia({
	file,
	settings,
	info,
	onProgress,
	signal,
}: {
	file: File;
	settings: ConvertSettings;
	info: MediaInfo;
	onProgress: ProgressFn;
	signal: AbortSignal;
}): Promise<Blob> {
	const plan = planVideo({ settings, source: info });
	if (!info.decodable) throw new NeedsFallbackError("WebCodecs can't decode this file");
	if (settings.format === "gif") {
		const { convertToGif } = await import("./gif");
		return convertToGif({ file, plan, onProgress, signal });
	}

	const lib = await mb();
	const { Input, Output, Conversion, ALL_FORMATS, BlobSource, BufferTarget, getFirstEncodableVideoCodec, getFirstEncodableAudioCodec } = lib;

	const formats: Record<string, () => MbOutputFormat> = {
		mp4: () => new lib.Mp4OutputFormat({ fastStart: "in-memory" }),
		webm: () => new lib.WebMOutputFormat(),
		mp3: () => new lib.Mp3OutputFormat(),
		wav: () => new lib.WavOutputFormat(),
		ogg: () => new lib.OggOutputFormat(),
	};
	const videoCodecs: Record<string, VideoCodec[]> = { mp4: ["avc", "hevc", "vp9", "av1"], webm: ["vp9", "vp8", "av1"] };
	const audioCodecs: Record<string, AudioCodec[]> = {
		mp4: ["aac", "opus"],
		webm: ["opus", "vorbis"],
		mp3: ["mp3"],
		wav: ["pcm-s16"],
		ogg: ["opus", "vorbis"],
	};

	const makeFormat = formats[settings.format];
	if (!makeFormat) throw new Error(`Unsupported output: ${settings.format}`);
	const wantedAudio = audioCodecs[settings.format] ?? [];
	if (wantedAudio[0] === "mp3" || wantedAudio[0] === "aac") await ensureEncoderOnce(wantedAudio[0]);

	const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
	const target = new BufferTarget();
	const output = new Output({ format: makeFormat(), target });

	let video: ConversionVideoOptions = { discard: true };
	if (!plan.discardVideo && info.hasVideo) {
		const codec = await getFirstEncodableVideoCodec(videoCodecs[settings.format] ?? [], {
			width: plan.width,
			height: plan.height,
			bitrate: plan.videoBitrate,
		});
		if (!codec) throw new NeedsFallbackError("No video encoder available");
		video = {
			codec,
			width: plan.width,
			height: plan.height,
			fit: "contain",
			frameRate: plan.fps,
			bitrate: plan.videoBitrate,
			forceTranscode: true,
		};
	}

	let audio: ConversionAudioOptions = { discard: true };
	if (!plan.discardAudio && info.hasAudio) {
		const codec = await getFirstEncodableAudioCodec(wantedAudio, { bitrate: plan.audioBitrate });
		if (!codec) throw new NeedsFallbackError("No audio encoder available");
		audio = { codec, ...(codec !== "pcm-s16" && { bitrate: plan.audioBitrate }) };
	}

	const trim = trimOptions(plan, info.duration);
	const conversion = await Conversion.init({ input, output, video, audio, ...(trim && { trim }), showWarnings: false });
	if (!conversion.isValid) {
		const reasons = conversion.discardedTracks.map((t) => t.reason);
		input.dispose();
		if (reasons.some((r) => r === "undecodable_source_codec" || r === "unknown_source_codec" || r === "no_encodable_target_codec")) {
			throw new NeedsFallbackError(reasons.join(", "));
		}
		throw new Error(`Can't convert this file (${reasons.join(", ") || "no usable tracks"})`);
	}
	conversion.onProgress = (p) => onProgress(p);
	const abort = () => void conversion.cancel();
	signal.addEventListener("abort", abort, { once: true });
	try {
		await conversion.execute();
	} finally {
		signal.removeEventListener("abort", abort);
		input.dispose();
	}
	signal.throwIfAborted();
	if (!target.buffer) throw new Error("The encoder produced no output");
	return new Blob([target.buffer], { type: OUTPUT_FORMATS[settings.format].mime });
}

function trimOptions(plan: VideoPlan, duration: number) {
	const start = plan.trimStart > 0.001 ? plan.trimStart : undefined;
	const end = plan.trimEnd < duration - 0.001 ? plan.trimEnd : undefined;
	if (start === undefined && end === undefined) return null;
	return { start, end };
}

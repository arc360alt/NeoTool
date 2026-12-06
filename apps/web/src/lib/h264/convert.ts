/**
 * Converts one video to H.264 + AAC MP4 for NeoCut.
 *
 * mediabunny (WebCodecs) runs first: it copies streams that are already
 * H.264 / AAC and re-encodes the rest with the browser's encoder. When the
 * browser can't decode the source (HEVC on Linux Chrome or most Firefox
 * builds) or can't encode H.264 at this size, ffmpeg.wasm takes over.
 */
import type { ConversionAudioOptions, ConversionVideoOptions, Quality } from "mediabunny";
import type { MediaInfo } from "@/lib/convert/media";
import {
	AUDIO_BITRATE,
	ffmpegH264Args,
	KEYFRAME_SECONDS,
	planH264,
	type H264Plan,
	type H264Quality,
	type H264Settings,
} from "./plan";

type ProgressFn = (progress: number) => void;

export async function convertToH264({
	file,
	info,
	settings,
	onProgress,
	onStatus,
	signal,
}: {
	file: File;
	info: MediaInfo | null;
	settings: H264Settings;
	onProgress: ProgressFn;
	onStatus: (status: string) => void;
	signal: AbortSignal;
}): Promise<Blob> {
	if (info && !info.hasVideo) throw new Error("This file has no video track");
	const plan = planH264({ settings, source: info });

	if (info?.decodable) {
		const { NeedsFallbackError } = await import("@/lib/convert/media");
		try {
			onStatus(plan.copyVideo ? "Repackaging…" : "Converting…");
			return await withMediabunny({ file, info, settings, plan, onProgress, signal });
		} catch (error) {
			if (!(error instanceof NeedsFallbackError)) throw error;
		}
	}

	const { runFFmpeg } = await import("@/lib/convert/ffmpeg");
	return runFFmpeg({
		file,
		outExt: "mp4",
		mime: "video/mp4",
		buildArgs: (input, output) => ffmpegH264Args({ input, output, settings, plan }),
		onProgress,
		onStatus,
		signal,
	});
}

async function withMediabunny({
	file,
	info,
	settings,
	plan,
	onProgress,
	signal,
}: {
	file: File;
	info: MediaInfo;
	settings: H264Settings;
	plan: H264Plan;
	onProgress: ProgressFn;
	signal: AbortSignal;
}): Promise<Blob> {
	const lib = await import("mediabunny");
	const { ensureEncoderOnce, NeedsFallbackError } = await import("@/lib/convert/media");
	const { Input, Output, Conversion, ALL_FORMATS, BlobSource, BufferTarget, Mp4OutputFormat, canEncodeVideo } = lib;

	if (!plan.copyVideo && !(await canEncodeVideo("avc", { width: plan.width, height: plan.height }))) {
		throw new NeedsFallbackError("This browser can't encode H.264 at this size");
	}
	if (info.hasAudio && !plan.copyAudio) await ensureEncoderOnce("aac");

	const quality: Record<H264Quality, Quality> = {
		high: lib.QUALITY_VERY_HIGH,
		balanced: lib.QUALITY_HIGH,
		small: lib.QUALITY_MEDIUM,
	};

	const video: ConversionVideoOptions = plan.copyVideo
		? { codec: "avc" }
		: {
				codec: "avc",
				width: plan.width,
				height: plan.height,
				fit: "contain",
				quality: quality[settings.quality],
				keyFrameInterval: KEYFRAME_SECONDS,
				// Bake rotation into the pixels so every player and editor shows it upright.
				allowTransformationMetadata: false,
				forceTranscode: true,
			};
	const audio: ConversionAudioOptions = plan.copyAudio ? { codec: "aac" } : { codec: "aac", bitrate: AUDIO_BITRATE };

	const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
	const target = new BufferTarget();
	const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });

	try {
		const conversion = await Conversion.init({ input, output, video, audio, showWarnings: false });
		const keptVideo = conversion.utilizedTracks.some((t) => t.isVideoTrack());
		const keptAudio = conversion.utilizedTracks.some((t) => t.isAudioTrack());
		if (!conversion.isValid || !keptVideo || (info.hasAudio && !keptAudio)) {
			// Never silently drop the picture or the sound: let ffmpeg try instead.
			const reasons = conversion.discardedTracks.map((t) => t.reason).join(", ");
			throw new NeedsFallbackError(reasons || "no usable tracks");
		}
		conversion.onProgress = (p) => onProgress(p);
		const abort = () => void conversion.cancel();
		signal.addEventListener("abort", abort, { once: true });
		try {
			await conversion.execute();
		} finally {
			signal.removeEventListener("abort", abort);
		}
	} finally {
		input.dispose();
	}
	signal.throwIfAborted();
	if (!target.buffer) throw new Error("The encoder produced no output");
	return new Blob([target.buffer], { type: "video/mp4" });
}

/**
 * ffmpeg.wasm fallback, used only when WebCodecs can't decode a file (e.g.
 * ProRes MOV, AVI, WMV, or HEVC in browsers without an HEVC decoder). ffmpeg runs in its own worker; the core (~30 MB)
 * is fetched from jsDelivr the first time it's needed. Files never leave
 * the device.
 */
import type { FFmpeg } from "@ffmpeg/ffmpeg";
import { OUTPUT_FORMATS } from "./formats";
import { ffmpegArgs, planVideo, type ConvertSettings } from "./options";
import type { MediaInfo, ProgressFn } from "./media";

const CORE_BASE = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm";

let instance: Promise<FFmpeg> | null = null;

async function load(): Promise<FFmpeg> {
	const [{ FFmpeg }, { toBlobURL }] = await Promise.all([import("@ffmpeg/ffmpeg"), import("@ffmpeg/util")]);
	const ffmpeg = new FFmpeg();
	await ffmpeg.load({
		coreURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.js`, "text/javascript"),
		wasmURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.wasm`, "application/wasm"),
	});
	return ffmpeg;
}

function getFFmpeg(): Promise<FFmpeg> {
	if (!instance) {
		instance = load().catch((error) => {
			instance = null;
			throw error;
		});
	}
	return instance;
}

/**
 * Runs one ffmpeg command over `file`. `buildArgs` gets the virtual input and
 * output names. Shared by the Converter and the H.264 tool.
 */
export async function runFFmpeg({
	file,
	outExt,
	mime,
	buildArgs,
	onProgress,
	onStatus,
	signal,
}: {
	file: File;
	outExt: string;
	mime: string;
	buildArgs: (input: string, output: string) => string[];
	onProgress: ProgressFn;
	onStatus?: (status: string) => void;
	signal: AbortSignal;
}): Promise<Blob> {
	onStatus?.("Loading ffmpeg…");
	const ffmpeg = await getFFmpeg();
	signal.throwIfAborted();
	onStatus?.("Converting with ffmpeg…");

	const ext = file.name.match(/\.[a-z0-9]+$/i)?.[0] ?? "";
	const inName = `input${ext}`;
	const outName = `output.${outExt}`;
	const args = buildArgs(inName, outName);

	const progress = ({ progress }: { progress: number }) => onProgress(Math.min(1, Math.max(0, progress)));
	ffmpeg.on("progress", progress);
	const abort = () => {
		// Terminating is the only way to stop a running exec; reload next time.
		ffmpeg.terminate();
		instance = null;
	};
	signal.addEventListener("abort", abort, { once: true });
	try {
		await ffmpeg.writeFile(inName, new Uint8Array(await file.arrayBuffer()));
		const code = await ffmpeg.exec(args);
		signal.throwIfAborted();
		if (code !== 0) throw new Error(`ffmpeg exited with code ${code}`);
		const data = await ffmpeg.readFile(outName);
		if (typeof data === "string") throw new Error("Unexpected ffmpeg output");
		return new Blob([data as BlobPart], { type: mime });
	} finally {
		signal.removeEventListener("abort", abort);
		ffmpeg.off("progress", progress);
		if (!signal.aborted) {
			await Promise.allSettled([ffmpeg.deleteFile(inName), ffmpeg.deleteFile(outName)]);
		}
	}
}

export async function convertWithFFmpeg({
	file,
	settings,
	info,
	onProgress,
	onStatus,
	signal,
}: {
	file: File;
	settings: ConvertSettings;
	info: MediaInfo | null;
	onProgress: ProgressFn;
	onStatus?: (status: string) => void;
	signal: AbortSignal;
}): Promise<Blob> {
	const plan = planVideo({
		settings,
		source: info ?? { width: 0, height: 0, fps: 0, duration: Number.POSITIVE_INFINITY, hasAudio: true },
	});
	const format = OUTPUT_FORMATS[settings.format];
	return runFFmpeg({
		file,
		outExt: format.ext,
		mime: format.mime,
		buildArgs: (input, output) => ffmpegArgs({ input, output, settings, plan }),
		onProgress,
		onStatus,
		signal,
	});
}

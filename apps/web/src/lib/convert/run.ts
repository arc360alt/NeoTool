/** Runs one conversion job, choosing the right engine. */
import { OUTPUT_FORMATS, type MediaKind } from "./formats";
import type { ConvertSettings } from "./options";
import type { MediaInfo } from "./media";

export async function runConversion({
	file,
	kind,
	settings,
	info,
	onProgress,
	onStatus,
	signal,
}: {
	file: File;
	kind: MediaKind;
	settings: ConvertSettings;
	info: MediaInfo | null;
	onProgress: (progress: number) => void;
	onStatus: (status: string) => void;
	signal: AbortSignal;
}): Promise<Blob> {
	if (kind === "image") {
		const { convertImage } = await import("./image");
		onProgress(0.3);
		const blob = await convertImage(file, settings, signal);
		onProgress(1);
		return blob;
	}
	if (OUTPUT_FORMATS[settings.format].kind === "image") {
		throw new Error("Pick a video or audio output for this file");
	}
	const { convertMedia, NeedsFallbackError } = await import("./media");
	if (info) {
		try {
			return await convertMedia({ file, settings, info, onProgress, signal });
		} catch (error) {
			if (!(error instanceof NeedsFallbackError)) throw error;
		}
	}
	const { convertWithFFmpeg } = await import("./ffmpeg");
	return convertWithFFmpeg({ file, settings, info, onProgress, onStatus, signal });
}

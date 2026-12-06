import { describe, expect, test } from "bun:test";
import {
	CRF,
	DEFAULT_H264_SETTINGS,
	ffmpegH264Args,
	fitShortEdge,
	isAlreadyH264,
	isVideoFile,
	outputName,
	planH264,
	type SourceInfo,
} from "../plan";

const hevc: SourceInfo = { width: 3840, height: 2160, videoCodec: "hevc", audioCodec: "aac", hasAudio: true };
const avc: SourceInfo = { width: 1920, height: 1080, videoCodec: "avc", audioCodec: "opus", hasAudio: true };

describe("planH264", () => {
	test("HEVC is re-encoded at its own size and AAC audio is copied", () => {
		const plan = planH264({ settings: DEFAULT_H264_SETTINGS, source: hevc });
		expect(plan).toEqual({ copyVideo: false, copyAudio: true, width: 3840, height: 2160, resize: false });
	});

	test("H.264 video is copied; other audio is re-encoded", () => {
		const plan = planH264({ settings: DEFAULT_H264_SETTINGS, source: avc });
		expect(plan.copyVideo).toBe(true);
		expect(plan.copyAudio).toBe(false);
	});

	test("downscaling forces an H.264 re-encode", () => {
		const plan = planH264({ settings: { quality: "high", maxShortEdge: 720 }, source: avc });
		expect(plan.copyVideo).toBe(false);
		expect(plan).toMatchObject({ width: 1280, height: 720, resize: true });
	});

	test("the resolution limit applies to the short edge of portrait clips", () => {
		const portrait = { ...hevc, width: 2160, height: 3840 };
		const plan = planH264({ settings: { quality: "high", maxShortEdge: 1080 }, source: portrait });
		expect(plan).toMatchObject({ width: 1080, height: 1920 });
	});

	test("unknown sources are always re-encoded", () => {
		const plan = planH264({ settings: DEFAULT_H264_SETTINGS, source: null });
		expect(plan).toEqual({ copyVideo: false, copyAudio: false, width: 0, height: 0, resize: false });
	});
});

describe("fitShortEdge", () => {
	test("keeps sizes even and doesn't upscale", () => {
		expect(fitShortEdge({ width: 1281, height: 721, maxShortEdge: 1080 })).toEqual({ width: 1280, height: 720, resized: false });
		expect(fitShortEdge({ width: 1920, height: 1080, maxShortEdge: 2160 }).resized).toBe(false);
	});
});

describe("helpers", () => {
	test("isAlreadyH264", () => {
		expect(isAlreadyH264({ ...avc, audioCodec: "aac" })).toBe(true);
		expect(isAlreadyH264({ ...avc, hasAudio: false, audioCodec: null })).toBe(true);
		expect(isAlreadyH264(avc)).toBe(false);
		expect(isAlreadyH264(hevc)).toBe(false);
		expect(isAlreadyH264(null)).toBe(false);
	});

	test("outputName", () => {
		expect(outputName("IMG_0001.MOV")).toBe("IMG_0001-h264.mp4");
		expect(outputName("clip.final.mp4")).toBe("clip.final-h264.mp4");
		expect(outputName("noext")).toBe("noext-h264.mp4");
	});

	test("isVideoFile", () => {
		expect(isVideoFile({ name: "a.bin", type: "video/quicktime" })).toBe(true);
		expect(isVideoFile({ name: "clip.HEVC", type: "" })).toBe(true);
		expect(isVideoFile({ name: "song.mp3", type: "audio/mpeg" })).toBe(false);
	});
});

describe("ffmpegH264Args", () => {
	test("HEVC → libx264 8-bit High profile with AAC copy", () => {
		const settings = { quality: "balanced" as const, maxShortEdge: 0 };
		const args = ffmpegH264Args({ input: "in.mov", output: "out.mp4", settings, plan: planH264({ settings, source: hevc }) });
		const joined = args.join(" ");
		expect(joined).toContain("-c:v libx264");
		expect(joined).toContain(`-crf ${CRF.balanced}`);
		expect(joined).toContain("-pix_fmt yuv420p");
		expect(joined).toContain("-profile:v high");
		expect(joined).toContain("-c:a copy");
		expect(joined).toContain("-map 0:a:0?");
		expect(args.at(-1)).toBe("out.mp4");
	});

	test("H.264 sources are stream-copied", () => {
		const args = ffmpegH264Args({
			input: "in.mkv",
			output: "out.mp4",
			settings: DEFAULT_H264_SETTINGS,
			plan: planH264({ settings: DEFAULT_H264_SETTINGS, source: avc }),
		});
		expect(args.join(" ")).toContain("-c:v copy");
		expect(args.join(" ")).toContain("-c:a aac -b:a 192k");
		expect(args).not.toContain("-vf");
	});

	test("unknown size with a limit scales inside ffmpeg", () => {
		const settings = { quality: "high" as const, maxShortEdge: 1080 };
		const args = ffmpegH264Args({ input: "in.avi", output: "out.mp4", settings, plan: planH264({ settings, source: null }) });
		expect(args[args.indexOf("-vf") + 1]).toContain("min(ih,1080)");
	});
});

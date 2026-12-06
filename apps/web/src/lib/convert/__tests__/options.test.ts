import { describe, expect, test } from "bun:test";
import { detectKind, outputsFor } from "../formats";
import {
	bitrateForTargetSize,
	DISCORD_LIMIT_BYTES,
	ffmpegArgs,
	fitSize,
	planVideo,
	presetsFor,
	settingsForPreset,
} from "../options";

const source = { width: 1920, height: 1080, fps: 60, duration: 60, hasAudio: true };

describe("input detection", () => {
	test("uses MIME type, then extension", () => {
		expect(detectKind({ name: "a.bin", type: "video/mp4" })).toBe("video");
		expect(detectKind({ name: "clip.MOV", type: "" })).toBe("video");
		expect(detectKind({ name: "photo.heic", type: "" })).toBe("image");
		expect(detectKind({ name: "song.flac", type: "" })).toBe("audio");
		expect(detectKind({ name: "doc.pdf", type: "application/pdf" })).toBeNull();
	});

	test("audio files can't become video", () => {
		expect(outputsFor("audio")).not.toContain("mp4");
		expect(outputsFor("video")).toContain("gif");
		expect(outputsFor("video")).toContain("mp3");
	});
});

describe("presets", () => {
	test("each kind only sees presets that apply", () => {
		expect(presetsFor("image").map((p) => p.id)).toEqual(["custom", "discord", "shrink-images"]);
		expect(presetsFor("audio").map((p) => p.id)).toEqual(["custom", "discord", "audio-mp3"]);
		expect(presetsFor("video").map((p) => p.id)).toContain("web-mp4");
	});

	test("preset settings map to formats", () => {
		expect(settingsForPreset("discord", "video").format).toBe("mp4");
		expect(settingsForPreset("audio-mp3", "video")).toMatchObject({ format: "mp3", audioBitrate: 192_000 });
		expect(settingsForPreset("shrink-images", "image")).toMatchObject({ format: "webp", quality: 0.8, maxWidth: 2048 });
		// A preset that doesn't cover the kind falls back to defaults.
		expect(settingsForPreset("web-mp4", "image").format).toBe("webp");
	});
});

describe("sizing", () => {
	test("fitSize keeps aspect ratio and even dimensions", () => {
		expect(fitSize({ width: 3840, height: 2160, maxWidth: 1920, maxHeight: 1080 })).toEqual({ width: 1920, height: 1080 });
		expect(fitSize({ width: 1000, height: 3000, maxWidth: 0, maxHeight: 1000 })).toEqual({ width: 333, height: 1000 });
		expect(fitSize({ width: 1001, height: 501, maxWidth: 0, maxHeight: 0, even: true })).toEqual({ width: 1000, height: 500 });
		expect(fitSize({ width: 640, height: 480, maxWidth: 1920, maxHeight: 1080 })).toEqual({ width: 640, height: 480 });
	});

	test("bitrate for a target size leaves room for audio", () => {
		const bitrate = bitrateForTargetSize({ targetBytes: 10_000_000, duration: 60, audioBitrate: 96_000 });
		const bytes = ((bitrate + 96_000) * 60) / 8;
		expect(bytes).toBeLessThan(10_000_000);
		expect(bytes).toBeGreaterThan(9_000_000);
		expect(bitrateForTargetSize({ targetBytes: 1000, duration: 600, audioBitrate: 0 })).toBe(100_000);
	});
});

describe("planVideo", () => {
	test("Discord preset fits the size limit and lowers resolution for long clips", () => {
		const settings = settingsForPreset("discord", "video");
		const plan = planVideo({ settings, source: { ...source, duration: 300 } });
		const bytes = ((plan.videoBitrate + plan.audioBitrate) * 300) / 8;
		expect(bytes).toBeLessThan(DISCORD_LIMIT_BYTES);
		expect(plan.height).toBeLessThanOrEqual(480);
		expect(plan.fps).toBe(30);
		expect(plan.width % 2).toBe(0);
	});

	test("trims shorten the budget window", () => {
		const settings = { ...settingsForPreset("discord", "video"), trimStart: 10, trimEnd: 20 };
		const plan = planVideo({ settings, source });
		expect(plan.trimStart).toBe(10);
		expect(plan.trimEnd).toBe(20);
		// Ten seconds of a 9.5 MB budget is a high bitrate, so 1080p stays.
		expect(plan.height).toBe(1080);
	});

	test("web MP4 caps 4K at 1080p30", () => {
		const plan = planVideo({ settings: settingsForPreset("web-mp4", "video"), source: { ...source, width: 3840, height: 2160 } });
		expect(plan).toMatchObject({ width: 1920, height: 1080, fps: 30 });
	});

	test("audio-only output discards video", () => {
		const plan = planVideo({ settings: settingsForPreset("audio-mp3", "video"), source });
		expect(plan.discardVideo).toBe(true);
		expect(plan.discardAudio).toBe(false);
	});

	test("GIF is small and silent", () => {
		const plan = planVideo({ settings: { ...settingsForPreset("custom", "video"), format: "gif" }, source });
		expect(plan.width).toBeLessThanOrEqual(480);
		expect(plan.fps).toBe(12);
		expect(plan.discardAudio).toBe(true);
	});

	test("portrait clips cap the short edge", () => {
		const plan = planVideo({
			settings: settingsForPreset("discord", "video"),
			source: { ...source, width: 1080, height: 1920, duration: 300 },
		});
		expect(plan.width).toBeLessThanOrEqual(480);
		expect(plan.height).toBeGreaterThan(plan.width);
	});
});

describe("ffmpeg arguments", () => {
	test("MP4 with trim, scaling and bitrate", () => {
		const settings = { ...settingsForPreset("web-mp4", "video"), trimStart: 5, trimEnd: 15 };
		const plan = planVideo({ settings, source });
		const args = ffmpegArgs({ input: "in.mov", output: "out.mp4", settings, plan });
		expect(args.slice(0, 4)).toEqual(["-ss", "5.000", "-i", "in.mov"]);
		expect(args).toContain("-t");
		expect(args[args.indexOf("-t") + 1]).toBe("10.000");
		expect(args).toContain("libx264");
		expect(args[args.indexOf("-vf") + 1]).toBe("fps=30,scale=1920:1080:flags=lanczos");
		expect(args).toContain("aac");
		expect(args.at(-1)).toBe("out.mp4");
	});

	test("MP3 drops video", () => {
		const settings = settingsForPreset("audio-mp3", "video");
		const args = ffmpegArgs({ input: "in.avi", output: "out.mp3", settings, plan: planVideo({ settings, source }) });
		expect(args).toContain("-vn");
		expect(args).toContain("libmp3lame");
		expect(args[args.indexOf("-b:a") + 1]).toBe("192k");
	});

	test("unknown source keeps size and uses CRF", () => {
		const settings = settingsForPreset("custom", "video");
		const plan = planVideo({
			settings,
			source: { width: 0, height: 0, fps: 0, duration: Number.POSITIVE_INFINITY, hasAudio: true },
		});
		const args = ffmpegArgs({ input: "in.wmv", output: "out.mp4", settings, plan });
		expect(args).not.toContain("-t");
		expect(args[args.indexOf("-vf") + 1]).toBe("scale=trunc(iw/2)*2:trunc(ih/2)*2");
		expect(args).toContain("-crf");
	});

	test("GIF uses a generated palette", () => {
		const settings = { ...settingsForPreset("custom", "video"), format: "gif" as const };
		const args = ffmpegArgs({ input: "in.mov", output: "out.gif", settings, plan: planVideo({ settings, source }) });
		expect(args[args.indexOf("-vf") + 1]).toContain("palettegen");
		expect(args).toContain("-an");
	});
});

import {
	ColorsIcon,
	FileExportIcon,
	FileVideoIcon,
	RecordIcon,
	TextFontIcon,
} from "@hugeicons/core-free-icons";

type Icon = typeof RecordIcon;

export type ToolId = "record" | "palette" | "convert" | "h264" | "font";

export type ToolInfo = {
	id: ToolId;
	name: string;
	href: `/${string}`;
	icon: Icon;
	tagline: string;
	description: string;
	highlights: string[];
};

export const TOOLS: ToolInfo[] = [
	{
		id: "record",
		name: "Recorder",
		href: "/record",
		icon: RecordIcon,
		tagline: "Screen, webcam & mic",
		description:
			"Record your screen, a window or a tab with a webcam bubble and microphone. Trim it and download, or send it straight to the converter.",
		highlights: ["Picture-in-picture webcam", "Pause, resume & trim", "Mic level meters"],
	},
	{
		id: "palette",
		name: "Palette",
		href: "/palette",
		icon: ColorsIcon,
		tagline: "Colours & contrast",
		description:
			"Generate harmonious palettes, build tints and shades, check contrast, make gradients and export to CSS, Tailwind, ASE and more.",
		highlights: ["Harmonies & image picking", "WCAG + APCA contrast", "Colour-blindness preview"],
	},
	{
		id: "convert",
		name: "Converter",
		href: "/convert",
		icon: FileExportIcon,
		tagline: "Video, audio & images",
		description:
			"Convert and compress video, audio and images in a batch queue. MP4, WebM, GIF, MP3, WAV, Ogg, PNG, JPEG, WebP and AVIF.",
		highlights: ["Compress for Discord", "Resize, trim & strip EXIF", "Batch ZIP download"],
	},
	{
		id: "h264",
		name: "H.264",
		href: "/h264",
		icon: FileVideoIcon,
		tagline: "HEVC to H.264 for NeoCut",
		description:
			"Convert H.265 (HEVC) phone clips and other video to H.264 MP4 so they open in NeoCut. Already-H.264 files are repackaged without re-encoding.",
		highlights: ["iPhone & Android HEVC", "Editing-friendly key frames", "Batch ZIP download"],
	},
	{
		id: "font",
		name: "Font",
		href: "/font",
		icon: TextFontIcon,
		tagline: "Test & edit fonts",
		description:
			"Test fonts with waterfalls, glyph grids and OpenType features, then edit outlines, kerning and metrics and export a working font.",
		highlights: ["Side-by-side tester", "Glyph outline editor", "OTF & WOFF export"],
	},
];

export function getTool(id: ToolId): ToolInfo {
	const tool = TOOLS.find((t) => t.id === id);
	if (!tool) throw new Error(`Unknown tool: ${id}`);
	return tool;
}

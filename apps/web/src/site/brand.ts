export const SITE_URL =
	process.env.NEXT_PUBLIC_SITE_URL ?? "https://tool.neokit.org";

export const SITE_INFO = {
	title: "NeoTool",
	description:
		"Small creative tools in one place: screen recorder, colour palettes, file converter, H.264 converter for NeoCut and font editor. Everything runs in your browser. Private, free, no account needed.",
	url: SITE_URL,
	openGraphImage: "/open-graph/default.png",
	twitterImage: "/open-graph/default.png",
	favicon: "/favicon.ico",
};

export const DEFAULT_LOGO_URL = "/logos/neotool/logo.svg";

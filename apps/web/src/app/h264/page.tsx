import type { Metadata } from "next";
import { ToolPage } from "@/app/base-page";
import { pageMetadata } from "@/app/metadata";
import { H264Loader } from "@/components/h264/loader";

export const metadata: Metadata = pageMetadata({
	title: "H.264 for NeoCut",
	description:
		"Convert H.265 (HEVC) and other videos to H.264 MP4 so they open in NeoCut. Runs in your browser; files are never uploaded.",
	path: "/h264",
});

export default function H264Page() {
	return (
		<ToolPage
			title="H.264 for NeoCut"
			description="Turn H.265 (HEVC) and other video into H.264 MP4 that NeoCut can edit. Everything is processed on your device."
		>
			<H264Loader />
		</ToolPage>
	);
}

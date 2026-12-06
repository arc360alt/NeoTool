import type { Metadata } from "next";
import { ToolPage } from "@/app/base-page";
import { pageMetadata } from "@/app/metadata";
import { ConvertLoader } from "@/components/convert/loader";

export const metadata: Metadata = pageMetadata({
	title: "Converter",
	description:
		"Convert and compress video, audio and images in your browser. MP4, WebM, GIF, MP3, WAV, Ogg, PNG, JPEG, WebP and AVIF, with batch ZIP download.",
	path: "/convert",
});

export default function ConvertPage() {
	return (
		<ToolPage
			title="Converter"
			description="Convert and compress video, audio and images. Everything is processed on your device."
		>
			<ConvertLoader />
		</ToolPage>
	);
}

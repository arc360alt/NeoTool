import type { Metadata } from "next";
import { ToolPage } from "@/app/base-page";
import { pageMetadata } from "@/app/metadata";
import { FontLoader } from "@/components/font/loader";

export const metadata: Metadata = pageMetadata({
	title: "Font",
	description:
		"Test fonts with waterfalls, glyph grids and OpenType features, then edit glyph outlines, metrics and kerning and export OTF, TTF or WOFF. All in your browser.",
	path: "/font",
});

export default function FontPage() {
	return (
		<ToolPage
			title="Font"
			description="A lightweight font tester and editor. Fonts you open stay on your device."
		>
			<FontLoader />
		</ToolPage>
	);
}

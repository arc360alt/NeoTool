import type { Metadata } from "next";
import { ToolPage } from "@/app/base-page";
import { pageMetadata } from "@/app/metadata";
import { PaletteLoader } from "@/components/palette/loader";

export const metadata: Metadata = pageMetadata({
	title: "Palette",
	description:
		"Generate colour palettes from harmonies or images, build tints and shades, check WCAG and APCA contrast, make gradients and export to CSS, Tailwind or ASE.",
	path: "/palette",
});

export default function PalettePage() {
	return (
		<ToolPage
			title="Palette"
			description="Generate palettes, check contrast and export colours. Share links keep the palette in the URL, not on a server."
		>
			<PaletteLoader />
		</ToolPage>
	);
}

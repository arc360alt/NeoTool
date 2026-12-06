"use client";

import { Download01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { downloadBlob, downloadText } from "@/lib/files";
import { readableTextColor } from "@/lib/palette/color";
import {
	EXPORT_FORMATS,
	exportText,
	slugify,
	toAse,
	toSvg,
	type ExportFormat,
	type ExportPalette,
} from "@/lib/palette/export";
import { NEOIMAGE_URL } from "@/site/neokit";
import { usePalette } from "./store";
import { copyText } from "./copy";

const MIME: Record<string, string> = {
	css: "text/css",
	js: "text/javascript",
	json: "application/json",
	svg: "image/svg+xml",
};

function currentPalette(): ExportPalette {
	const { name, swatches } = usePalette.getState();
	return { name, colors: swatches.map((s) => s.hex) };
}

async function renderPng(palette: ExportPalette): Promise<Blob> {
	const size = 240;
	const canvas = document.createElement("canvas");
	canvas.width = size * palette.colors.length;
	canvas.height = size + 64;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas unavailable");
	palette.colors.forEach((hex, i) => {
		ctx.fillStyle = hex;
		ctx.fillRect(i * size, 0, size, size + 64);
		ctx.fillStyle = readableTextColor(hex);
		ctx.font = "600 26px ui-monospace, monospace";
		ctx.textAlign = "center";
		ctx.fillText(hex.toUpperCase(), i * size + size / 2, size + 36);
	});
	return new Promise((resolve, reject) =>
		canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG failed"))), "image/png"),
	);
}

export async function exportPalette(format: ExportFormat) {
	const palette = currentPalette();
	const meta = EXPORT_FORMATS.find((f) => f.id === format);
	const filename = `${slugify(palette.name)}.${meta?.ext ?? "txt"}`;
	if (format === "png") {
		downloadBlob(await renderPng(palette), filename);
	} else if (format === "ase") {
		downloadBlob(new Blob([toAse(palette) as BlobPart], { type: "application/octet-stream" }), filename);
	} else {
		downloadText(exportText(format, palette), filename, MIME[meta?.ext ?? ""] ?? "text/plain");
	}
}

/** Labelled SVG swatches: NeoImage imports SVG files as editable shapes. */
function exportForNeoImage() {
	const palette = currentPalette();
	const svg = toSvg(palette).replace(
		"</svg>",
		`${palette.colors
			.map(
				(hex, i) =>
					`  <text x="${i * 120 + 60}" y="108" font-family="monospace" font-size="14" text-anchor="middle" fill="${readableTextColor(hex)}">${hex.toUpperCase()}</text>`,
			)
			.join("\n")}\n</svg>`,
	);
	downloadText(svg, `${slugify(palette.name)}-neoimage.svg`, "image/svg+xml");
	toast.success("Saved swatches for NeoImage", {
		description: "Drop the SVG onto a NeoImage canvas to get one editable shape per colour.",
		action: { label: "Open NeoImage", onClick: () => window.open(NEOIMAGE_URL, "_blank", "noopener") },
	});
}

export function ExportMenu() {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button variant="outline">
					<HugeiconsIcon icon={Download01Icon} />
					Export
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-56">
				<DropdownMenuLabel>Download</DropdownMenuLabel>
				{EXPORT_FORMATS.map((format) => (
					<DropdownMenuItem key={format.id} onClick={() => void exportPalette(format.id)}>
						{format.label}
					</DropdownMenuItem>
				))}
				<DropdownMenuSeparator />
				<DropdownMenuLabel>Copy</DropdownMenuLabel>
				<DropdownMenuItem onClick={() => copyText(exportText("css", currentPalette()), "Copied CSS variables")}>
					CSS variables
				</DropdownMenuItem>
				<DropdownMenuItem onClick={() => copyText(exportText("tailwind", currentPalette()), "Copied @theme block")}>
					Tailwind @theme
				</DropdownMenuItem>
				<DropdownMenuItem onClick={() => copyText(currentPalette().colors.join(", "), "Copied hex list")}>
					Hex list
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem onClick={exportForNeoImage}>For NeoImage (SVG)</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

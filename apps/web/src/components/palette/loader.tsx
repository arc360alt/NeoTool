"use client";

import dynamic from "next/dynamic";
import { ToolLoading } from "@/components/tool/client-only";

export const PaletteLoader = dynamic(
	() => import("./palette-tool").then((m) => m.PaletteTool),
	{ ssr: false, loading: () => <ToolLoading /> },
);

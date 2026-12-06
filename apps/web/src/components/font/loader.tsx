"use client";

import dynamic from "next/dynamic";
import { ToolLoading } from "@/components/tool/client-only";

export const FontLoader = dynamic(
	() => import("./font-tool").then((m) => m.FontTool),
	{ ssr: false, loading: () => <ToolLoading /> },
);

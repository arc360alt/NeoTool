"use client";

import dynamic from "next/dynamic";
import { ToolLoading } from "@/components/tool/client-only";

export const ConvertLoader = dynamic(
	() => import("./convert-tool").then((m) => m.ConvertTool),
	{ ssr: false, loading: () => <ToolLoading /> },
);

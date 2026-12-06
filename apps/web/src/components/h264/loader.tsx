"use client";

import dynamic from "next/dynamic";
import { ToolLoading } from "@/components/tool/client-only";

export const H264Loader = dynamic(
	() => import("./h264-tool").then((m) => m.H264Tool),
	{ ssr: false, loading: () => <ToolLoading /> },
);

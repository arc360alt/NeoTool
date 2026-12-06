"use client";

import dynamic from "next/dynamic";
import { ToolLoading } from "@/components/tool/client-only";

export const RecordLoader = dynamic(
	() => import("./record-tool").then((m) => m.RecordTool),
	{ ssr: false, loading: () => <ToolLoading /> },
);

"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
	ArrowUpRight01Icon,
	Cancel01Icon,
	Delete02Icon,
	Download01Icon,
	PlayIcon,
	Video01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropZone } from "@/components/tool/drop-zone";
import { Field, Panel } from "@/components/tool/panel";
import { downloadBlob, formatBytes, formatDuration, timestampName, zipFiles } from "@/lib/files";
import {
	ACCEPT_VIDEO,
	codecLabel,
	isAlreadyH264,
	planH264,
	QUALITY_OPTIONS,
	RESOLUTION_OPTIONS,
	type H264Quality,
} from "@/lib/h264/plan";
import { NEOKIT_APPS } from "@/site/neokit";
import { cn } from "@/utils/ui";
import { useH264, type H264Job } from "./store";

const NEOCUT_URL = NEOKIT_APPS.find((app) => app.name === "NeoCut")?.url ?? "https://cut.neokit.org";

export function H264Tool() {
	const jobs = useH264((s) => s.jobs);
	const settings = useH264((s) => s.settings);
	const { addFiles, updateSettings, start, cancelAll, clear } = useH264.getState();
	const [zipping, setZipping] = useState(false);

	const done = jobs.filter((j) => j.result);
	const busy = jobs.some((j) => j.status === "running" || j.status === "queued");
	const pending = jobs.filter((j) => j.status !== "done" && j.status !== "running" && j.status !== "queued");

	const downloadZip = async () => {
		setZipping(true);
		try {
			const zip = await zipFiles(done.map((j) => ({ name: j.resultName, data: j.result as Blob })));
			downloadBlob(zip, timestampName("neotool-h264", "zip"));
		} catch (error) {
			toast.error("Couldn't build the ZIP", { description: (error as Error).message });
		} finally {
			setZipping(false);
		}
	};

	return (
		<div className="flex flex-col gap-4">
			<DropZone
				accept={ACCEPT_VIDEO}
				onFiles={addFiles}
				acceptPaste
				compact={jobs.length > 0}
				title={jobs.length ? "Add more videos" : "Drop H.265 / HEVC videos"}
				hint={
					jobs.length
						? undefined
						: "iPhone and Android clips, MOV, MKV, MP4… Converted on your device, never uploaded."
				}
			/>

			<Panel title="Output" actions={<span className="text-muted-foreground text-xs">MP4 · H.264 · AAC</span>}>
				<div className="grid gap-4 sm:grid-cols-2">
					<Field label="Quality" hint={QUALITY_OPTIONS.find((q) => q.id === settings.quality)?.hint}>
						<Select value={settings.quality} onValueChange={(v) => updateSettings({ quality: v as H264Quality })}>
							<SelectTrigger className="h-9" aria-label="Quality">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{QUALITY_OPTIONS.map((q) => (
									<SelectItem key={q.id} value={q.id}>
										{q.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</Field>
					<Field label="Resolution" hint="Downscaling makes editing smoother on slower machines.">
						<Select
							value={String(settings.maxShortEdge)}
							onValueChange={(v) => updateSettings({ maxShortEdge: Number(v) })}
						>
							<SelectTrigger className="h-9" aria-label="Resolution">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{RESOLUTION_OPTIONS.map((r) => (
									<SelectItem key={r.value} value={String(r.value)}>
										{r.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</Field>
				</div>
			</Panel>

			{jobs.length > 0 && (
				<>
					<div className="flex flex-wrap items-center gap-2">
						<Button asChild variant="outline">
							<a href={NEOCUT_URL} target="_blank" rel="noopener noreferrer">
								Open NeoCut
								<HugeiconsIcon icon={ArrowUpRight01Icon} />
							</a>
						</Button>
						<div className="ml-auto flex flex-wrap items-center gap-2">
							{busy && (
								<Button variant="outline" onClick={cancelAll}>
									<HugeiconsIcon icon={Cancel01Icon} />
									Cancel
								</Button>
							)}
							<Button onClick={() => start()} disabled={pending.length === 0 || jobs.some((j) => j.probing)}>
								<HugeiconsIcon icon={PlayIcon} />
								Convert {pending.length > 1 ? `all (${pending.length})` : ""}
							</Button>
							<Button variant="outline" onClick={downloadZip} disabled={done.length === 0 || zipping}>
								<HugeiconsIcon icon={Download01Icon} />
								{zipping ? "Zipping…" : `ZIP (${done.length})`}
							</Button>
							<Button variant="ghost" size="icon" className="size-9" aria-label="Clear all" onClick={clear}>
								<HugeiconsIcon icon={Delete02Icon} />
							</Button>
						</div>
					</div>

					<ul className="flex flex-col gap-2">
						{jobs.map((job) => (
							<JobRow key={job.id} job={job} />
						))}
					</ul>
				</>
			)}

			<div className="text-muted-foreground grid gap-3 pt-4 text-xs sm:grid-cols-2">
				<p>
					NeoCut edits H.264 video. This tool re-encodes H.265 (HEVC), VP9, AV1
					and other video to H.264 with AAC audio in an MP4, with a key frame
					every second so scrubbing stays smooth. Files that are already H.264
					are repackaged without losing quality.
				</p>
				<p>
					Your browser's built-in decoder (WebCodecs) is used when it supports
					HEVC, which is fast. Otherwise ffmpeg.wasm downloads once (~30 MB) and
					converts more slowly. HDR clips are converted to standard 8-bit
					colour, so they may look a little flatter.
				</p>
			</div>
		</div>
	);
}

function describe(job: H264Job): string {
	if (job.probing) return "Reading…";
	const info = job.info;
	if (!info) return "Unknown format (will use ffmpeg)";
	if (!info.hasVideo) return "No video track";
	const parts = [formatDuration(info.duration), `${info.width}×${info.height}`, `${Math.round(info.fps)} fps`];
	parts.push(codecLabel(info.videoCodec));
	if (info.audioCodec) parts.push(codecLabel(info.audioCodec));
	if (!info.decodable) parts.push("needs ffmpeg");
	return parts.join(" · ");
}

function JobRow({ job }: { job: H264Job }) {
	const settings = useH264((s) => s.settings);
	const { start, cancel, remove } = useH264.getState();
	const busy = job.status === "running" || job.status === "queued";
	const already = isAlreadyH264(job.info);
	const plan = job.info ? planH264({ settings, source: job.info }) : null;

	return (
		<li className="bg-card flex flex-wrap items-center gap-3 rounded-xl border p-3">
			<div className="bg-accent flex size-12 shrink-0 items-center justify-center rounded-md">
				<HugeiconsIcon icon={Video01Icon} className="text-muted-foreground size-5" />
			</div>
			<div className="flex min-w-0 flex-1 basis-56 flex-col">
				<div className="flex min-w-0 items-center gap-2">
					<span className="truncate text-sm font-medium" title={job.file.name}>
						{job.file.name}
					</span>
					{!job.probing && job.info?.hasVideo && (
						<Badge variant={already ? "secondary" : "outline"} className="shrink-0 px-1.5 py-0 text-[10px]">
							{already ? "Already H.264" : plan?.copyVideo ? "Repackage" : `${codecLabel(job.info.videoCodec)} → H.264`}
						</Badge>
					)}
				</div>
				<span className="text-muted-foreground truncate text-xs">{describe(job)}</span>
				<span className="text-xs tabular-nums">
					{formatBytes(job.file.size)}
					{job.result && (
						<>
							{" → "}
							<span className="font-semibold">{formatBytes(job.result.size)}</span>
						</>
					)}
				</span>
			</div>

			<div className="flex w-full items-center gap-2 sm:w-auto">
				<div className="flex w-full flex-col gap-1 sm:w-40">
					<span
						className={cn("truncate text-xs", job.status === "error" ? "text-destructive" : "text-muted-foreground")}
						title={job.error ?? undefined}
					>
						{job.status === "error" ? (job.error ?? "Failed") : job.statusText}
						{job.status === "running" && ` ${Math.round(job.progress * 100)}%`}
					</span>
					{(job.status === "running" || job.status === "done") && <Progress value={job.progress * 100} className="h-1.5" />}
				</div>
				{busy ? (
					<Button variant="outline" size="icon" className="size-8" aria-label="Cancel" onClick={() => cancel(job.id)}>
						<HugeiconsIcon icon={Cancel01Icon} />
					</Button>
				) : job.result ? (
					<Button size="icon" className="size-8" aria-label="Download" onClick={() => job.result && downloadBlob(job.result, job.resultName)}>
						<HugeiconsIcon icon={Download01Icon} />
					</Button>
				) : (
					<Button
						variant="outline"
						size="icon"
						className="size-8"
						aria-label="Convert"
						disabled={job.probing || (job.info !== null && !job.info.hasVideo)}
						onClick={() => start([job.id])}
					>
						<HugeiconsIcon icon={PlayIcon} />
					</Button>
				)}
				<Button variant="ghost" size="icon" className="size-8" aria-label="Remove" onClick={() => remove(job.id)}>
					<HugeiconsIcon icon={Delete02Icon} />
				</Button>
			</div>
		</li>
	);
}

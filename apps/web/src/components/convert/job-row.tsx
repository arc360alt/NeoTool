"use client";

import {
	Cancel01Icon,
	Delete02Icon,
	Download01Icon,
	Image01Icon,
	MusicNote01Icon,
	PlayIcon,
	Settings02Icon,
	Video01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { OUTPUT_FORMATS, outputsFor, type OutputFormat } from "@/lib/convert/formats";
import { presetsFor, type PresetId } from "@/lib/convert/options";
import { downloadBlob, formatBytes, formatDuration } from "@/lib/files";
import { cn } from "@/utils/ui";
import { useConvert, type Job } from "./store";
import { JobSettings } from "./job-settings";

const KIND_ICON = { image: Image01Icon, video: Video01Icon, audio: MusicNote01Icon };

function describe(job: Job): string {
	if (job.probing) return "Reading…";
	if (job.kind === "image") {
		return job.imageSize ? `${job.imageSize.width}×${job.imageSize.height}` : "Image";
	}
	const info = job.info;
	if (!info) return "Unknown format (will use ffmpeg)";
	const parts = [formatDuration(info.duration)];
	if (info.hasVideo) parts.push(`${info.width}×${info.height}`, `${Math.round(info.fps)} fps`);
	if (info.videoCodec) parts.push(info.videoCodec);
	if (info.audioCodec) parts.push(info.audioCodec);
	if (!info.decodable) parts.push("needs ffmpeg");
	return parts.join(" · ");
}

export function JobRow({ job }: { job: Job }) {
	const expanded = useConvert((s) => s.expandedId === job.id);
	const { setPreset, updateSettings, toggleExpanded, remove, start, cancel } = useConvert.getState();
	const busy = job.status === "running" || job.status === "queued";
	const after = job.result?.size;
	const change = after !== undefined ? Math.round((after / job.file.size - 1) * 100) : null;

	return (
		<li className="bg-card overflow-hidden rounded-xl border">
			<div className="flex flex-wrap items-center gap-3 p-3">
				<div className="bg-accent flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md">
					{job.previewUrl ? (
						// biome-ignore lint/performance/noImgElement: local object URL
						<img src={job.previewUrl} alt="" className="size-full object-cover" />
					) : (
						<HugeiconsIcon icon={KIND_ICON[job.kind]} className="text-muted-foreground size-5" />
					)}
				</div>
				<div className="flex min-w-0 flex-1 basis-48 flex-col">
					<span className="truncate text-sm font-medium" title={job.file.name}>
						{job.file.name}
					</span>
					<span className="text-muted-foreground truncate text-xs">{describe(job)}</span>
					<span className="text-xs tabular-nums">
						{formatBytes(job.file.size)}
						{after !== undefined && (
							<>
								{" → "}
								<span className="font-semibold">{formatBytes(after)}</span>
								<span className={cn("ml-1", change !== null && change <= 0 ? "text-constructive" : "text-caution")}>
									({change !== null && change > 0 ? "+" : ""}
									{change}%)
								</span>
							</>
						)}
					</span>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<Select value={job.presetId} onValueChange={(v) => setPreset(job.id, v as PresetId)} disabled={busy}>
						<SelectTrigger className="h-8 w-44" aria-label="Preset">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{presetsFor(job.kind).map((preset) => (
								<SelectItem key={preset.id} value={preset.id}>
									{preset.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<Select value={job.settings.format} onValueChange={(v) => updateSettings(job.id, { format: v as OutputFormat })} disabled={busy}>
						<SelectTrigger className="h-8 w-28" aria-label="Output format">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{outputsFor(job.kind).map((format) => (
								<SelectItem key={format} value={format}>
									{OUTPUT_FORMATS[format].label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<Button
						variant={expanded ? "secondary" : "ghost"}
						size="icon"
						className="size-8"
						aria-label="Settings"
						aria-expanded={expanded}
						onClick={() => toggleExpanded(job.id)}
					>
						<HugeiconsIcon icon={Settings02Icon} />
					</Button>
				</div>

				<div className="flex w-full items-center gap-2 sm:w-auto">
					<div className="flex w-full flex-col gap-1 sm:w-36">
						<span
							className={cn(
								"truncate text-xs",
								job.status === "error" ? "text-destructive" : "text-muted-foreground",
							)}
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
						<Button variant="outline" size="icon" className="size-8" aria-label="Convert" disabled={job.probing} onClick={() => start([job.id])}>
							<HugeiconsIcon icon={PlayIcon} />
						</Button>
					)}
					<Button variant="ghost" size="icon" className="size-8" aria-label="Remove" onClick={() => remove(job.id)}>
						<HugeiconsIcon icon={Delete02Icon} />
					</Button>
				</div>
			</div>
			{expanded && <JobSettings job={job} />}
		</li>
	);
}

"use client";

import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Field } from "@/components/tool/panel";
import { OUTPUT_FORMATS } from "@/lib/convert/formats";
import { planVideo } from "@/lib/convert/options";
import { formatDuration } from "@/lib/files";
import { useConvert, type Job } from "./store";

const FPS_OPTIONS = [0, 60, 30, 24, 15, 10];
const AUDIO_BITRATES = [0, 64_000, 96_000, 128_000, 192_000, 256_000, 320_000];

export function JobSettings({ job }: { job: Job }) {
	const update = (patch: Parameters<ReturnType<typeof useConvert.getState>["updateSettings"]>[1]) =>
		useConvert.getState().updateSettings(job.id, patch);
	const s = job.settings;
	const out = OUTPUT_FORMATS[s.format];
	const isImage = job.kind === "image";
	const hasVideoOut = out.kind === "video";
	const duration = job.info?.duration ?? 0;
	const plan = !isImage && job.info ? planVideo({ settings: s, source: job.info }) : null;

	return (
		<div className="grid gap-4 border-t p-4 sm:grid-cols-2 lg:grid-cols-4">
			{isImage && out.lossy && (
				<Field label={`Quality: ${Math.round(s.quality * 100)}%`}>
					<Slider min={0.1} max={1} step={0.01} value={[s.quality]} onValueChange={([quality]) => update({ quality })} aria-label="Quality" />
				</Field>
			)}
			{(isImage || hasVideoOut) && (
				<Field label="Max size (px)" hint="Longest edges; blank keeps the original.">
					<div className="flex items-center gap-1.5">
						<NumberInput value={s.maxWidth} placeholder="Width" onChange={(maxWidth) => update({ maxWidth })} />
						<span className="text-muted-foreground">×</span>
						<NumberInput value={s.maxHeight} placeholder="Height" onChange={(maxHeight) => update({ maxHeight })} />
					</div>
				</Field>
			)}
			{isImage && (
				<Field label="Metadata">
					<p className="text-muted-foreground text-sm">EXIF, GPS and other metadata are always removed.</p>
				</Field>
			)}

			{!isImage && (
				<Field label="Trim (seconds)" hint={duration ? `Clip length ${formatDuration(duration)}` : undefined}>
					<div className="flex items-center gap-1.5">
						<NumberInput
							value={s.trimStart ?? 0}
							step={0.1}
							placeholder="Start"
							onChange={(v) => update({ trimStart: v > 0 ? v : null })}
						/>
						<span className="text-muted-foreground">–</span>
						<NumberInput
							value={s.trimEnd ?? 0}
							step={0.1}
							placeholder={duration ? duration.toFixed(1) : "End"}
							onChange={(v) => update({ trimEnd: v > 0 ? v : null })}
						/>
					</div>
				</Field>
			)}

			{hasVideoOut && (
				<Field label="Frame rate">
					<Select value={String(s.fps)} onValueChange={(v) => update({ fps: Number(v) })}>
						<SelectTrigger className="h-9 w-full">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{FPS_OPTIONS.map((fps) => (
								<SelectItem key={fps} value={String(fps)}>
									{fps === 0 ? `Keep${job.info?.fps ? ` (${Math.round(job.info.fps)})` : ""}` : `${fps} fps`}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</Field>
			)}

			{hasVideoOut && s.format !== "gif" && (
				<Field label="Target size (MB)" hint="Sets the bitrate so the file fits.">
					<NumberInput
						value={s.targetBytes ? +(s.targetBytes / 1_000_000).toFixed(2) : 0}
						step={0.5}
						placeholder="None"
						onChange={(mb) => update({ targetBytes: mb > 0 ? mb * 1_000_000 : 0 })}
					/>
				</Field>
			)}

			{hasVideoOut && s.format !== "gif" && (
				<Field label="Max video bitrate (kbps)" hint={plan ? `Will use ${Math.round(plan.videoBitrate / 1000)} kbps at ${plan.width}×${plan.height}` : undefined}>
					<NumberInput
						value={s.videoBitrate ? Math.round(s.videoBitrate / 1000) : 0}
						step={100}
						placeholder="Auto"
						onChange={(kbps) => update({ videoBitrate: kbps > 0 ? kbps * 1000 : 0 })}
					/>
				</Field>
			)}

			{!isImage && s.format !== "gif" && s.format !== "wav" && (
				<Field label="Audio bitrate">
					<Select value={String(s.audioBitrate)} onValueChange={(v) => update({ audioBitrate: Number(v) })}>
						<SelectTrigger className="h-9 w-full">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{AUDIO_BITRATES.map((b) => (
								<SelectItem key={b} value={String(b)}>
									{b === 0 ? "Auto" : `${b / 1000} kbps`}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</Field>
			)}

			{hasVideoOut && s.format !== "gif" && (
				<Field label="Audio">
					<label className="flex h-9 items-center gap-2 text-sm">
						<Switch checked={s.removeAudio} onCheckedChange={(removeAudio) => update({ removeAudio })} />
						Remove audio
					</label>
				</Field>
			)}
		</div>
	);
}

function NumberInput({
	value,
	onChange,
	placeholder,
	step = 1,
}: {
	value: number;
	onChange: (value: number) => void;
	placeholder?: string;
	step?: number;
}) {
	return (
		<Input
			type="number"
			inputMode="decimal"
			min={0}
			step={step}
			placeholder={placeholder}
			value={value || ""}
			onChange={(event) => onChange(Number(event.target.value) || 0)}
		/>
	);
}

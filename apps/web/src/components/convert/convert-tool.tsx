"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Cancel01Icon, Delete02Icon, Download01Icon, PlayIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { DropZone } from "@/components/tool/drop-zone";
import { ACCEPT_ALL } from "@/lib/convert/formats";
import { PRESETS, type PresetId } from "@/lib/convert/options";
import { downloadBlob, formatBytes, timestampName, zipFiles } from "@/lib/files";
import { takeHandoff } from "@/lib/storage";
import { useConvert } from "./store";
import { JobRow } from "./job-row";

export function ConvertTool() {
	const jobs = useConvert((s) => s.jobs);
	const defaultPreset = useConvert((s) => s.defaultPreset);
	const { addFiles, applyPresetToAll, start, cancelAll, clear } = useConvert.getState();
	const [zipping, setZipping] = useState(false);

	// Files sent from another tool (e.g. a recording).
	useEffect(() => {
		void takeHandoff("convert").then((files) => {
			if (files.length) {
				addFiles(files);
				toast.success(`Added ${files.length === 1 ? files[0].name : `${files.length} files`} from the recorder`);
			}
		});
	}, [addFiles]);

	const done = jobs.filter((j) => j.result);
	const busy = jobs.some((j) => j.status === "running" || j.status === "queued");
	const pending = jobs.filter((j) => j.status !== "done" && j.status !== "running" && j.status !== "queued");
	const before = done.reduce((sum, j) => sum + j.file.size, 0);
	const after = done.reduce((sum, j) => sum + (j.result?.size ?? 0), 0);

	const downloadZip = async () => {
		setZipping(true);
		try {
			const zip = await zipFiles(done.map((j) => ({ name: j.resultName, data: j.result as Blob })));
			downloadBlob(zip, timestampName("neotool-converted", "zip"));
		} catch (error) {
			toast.error("Couldn't build the ZIP", { description: (error as Error).message });
		} finally {
			setZipping(false);
		}
	};

	return (
		<div className="flex flex-col gap-4">
			<DropZone
				accept={ACCEPT_ALL}
				onFiles={addFiles}
				acceptPaste
				compact={jobs.length > 0}
				title={jobs.length ? "Add more files" : "Drop videos, audio or images"}
				hint={
					jobs.length
						? undefined
						: "MP4, WebM, MOV, MKV, MP3, WAV, PNG, JPEG, WebP, HEIC… Converted on your device, never uploaded."
				}
			/>

			{jobs.length > 0 && (
				<>
					<div className="flex flex-wrap items-center gap-2">
						<span className="text-muted-foreground text-sm">Preset for all:</span>
						<Select value={defaultPreset} onValueChange={(v) => applyPresetToAll(v as PresetId)}>
							<SelectTrigger className="h-9 w-60" aria-label="Preset for all files">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{PRESETS.map((preset) => (
									<SelectItem key={preset.id} value={preset.id}>
										{preset.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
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

					{done.length > 0 && (
						<p className="text-muted-foreground text-right text-sm">
							{done.length} converted: {formatBytes(before)} → {formatBytes(after)}
							{before > 0 && ` (${Math.round((after / before - 1) * 100)}%)`}
						</p>
					)}
				</>
			)}

			<div className="text-muted-foreground grid gap-3 pt-4 text-xs sm:grid-cols-2">
				<p>
					Video and audio use your browser's built-in encoders (WebCodecs) and
					are fast. Files your browser can't decode fall back to ffmpeg.wasm,
					which downloads once (~30 MB) and is slower.
				</p>
				<p>
					Images are re-encoded on a canvas, which strips EXIF and location
					data. AVIF and WebP fall back to a WebAssembly encoder where the
					browser can't encode them.
				</p>
			</div>
		</div>
	);
}

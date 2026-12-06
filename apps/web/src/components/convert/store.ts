"use client";

import { create } from "zustand";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import { detectKind, OUTPUT_FORMATS, type MediaKind } from "@/lib/convert/formats";
import { presetsFor, settingsForPreset, type ConvertSettings, type PresetId } from "@/lib/convert/options";
import type { MediaInfo } from "@/lib/convert/media";
import { replaceExtension } from "@/lib/files";

export type JobStatus = "idle" | "queued" | "running" | "done" | "error" | "canceled";

export type Job = {
	id: string;
	file: File;
	kind: MediaKind;
	previewUrl: string | null;
	info: MediaInfo | null;
	imageSize: { width: number; height: number } | null;
	probing: boolean;
	presetId: PresetId;
	settings: ConvertSettings;
	status: JobStatus;
	statusText: string;
	progress: number;
	result: Blob | null;
	resultName: string;
	error: string | null;
};

type ConvertState = {
	jobs: Job[];
	defaultPreset: PresetId;
	expandedId: string | null;
	addFiles: (files: File[]) => void;
	setDefaultPreset: (preset: PresetId) => void;
	applyPresetToAll: (preset: PresetId) => void;
	setPreset: (id: string, preset: PresetId) => void;
	updateSettings: (id: string, patch: Partial<ConvertSettings>) => void;
	toggleExpanded: (id: string) => void;
	remove: (id: string) => void;
	clear: () => void;
	start: (ids?: string[]) => void;
	cancel: (id: string) => void;
	cancelAll: () => void;
};

const controllers = new Map<string, AbortController>();

function resolvePreset(preset: PresetId, kind: MediaKind): PresetId {
	return presetsFor(kind).some((p) => p.id === preset) ? preset : "custom";
}

export const useConvert = create<ConvertState>((set, get) => {
	const patch = (id: string, update: Partial<Job>) =>
		set({ jobs: get().jobs.map((job) => (job.id === id ? { ...job, ...update } : job)) });

	const probe = async (job: Job) => {
		try {
			if (job.kind === "image") {
				const { readImageInfo } = await import("@/lib/convert/image");
				patch(job.id, { imageSize: await readImageInfo(job.file), probing: false });
			} else {
				const { readMediaInfo } = await import("@/lib/convert/media");
				const info = await readMediaInfo(job.file);
				patch(job.id, { info, probing: false });
			}
		} catch {
			patch(job.id, { probing: false });
		}
	};

	let pumping = false;
	/** Runs queued jobs one at a time. */
	const pump = async () => {
		if (pumping) return;
		pumping = true;
		try {
			for (;;) {
				const job = get().jobs.find((j) => j.status === "queued");
				if (!job) break;
				// Wait for probing so trims and sizes use real metadata.
				while (get().jobs.find((j) => j.id === job.id)?.probing) {
					await new Promise((r) => setTimeout(r, 100));
				}
				const current = get().jobs.find((j) => j.id === job.id);
				if (!current || current.status !== "queued") continue;
				const controller = new AbortController();
				controllers.set(job.id, controller);
				patch(job.id, { status: "running", progress: 0, statusText: "Converting…", error: null, result: null });
				try {
					const { runConversion } = await import("@/lib/convert/run");
					const blob = await runConversion({
						file: current.file,
						kind: current.kind,
						settings: current.settings,
						info: current.info,
						signal: controller.signal,
						onProgress: (progress) => patch(job.id, { progress }),
						onStatus: (statusText) => patch(job.id, { statusText }),
					});
					patch(job.id, {
						status: "done",
						progress: 1,
						statusText: "Done",
						result: blob,
						resultName: replaceExtension(current.file.name, OUTPUT_FORMATS[current.settings.format].ext),
					});
				} catch (error) {
					if (controller.signal.aborted) {
						patch(job.id, { status: "canceled", statusText: "Canceled", progress: 0 });
					} else {
						const message = error instanceof Error ? error.message : String(error);
						patch(job.id, { status: "error", statusText: "Failed", error: message });
					}
				} finally {
					controllers.delete(job.id);
				}
			}
		} finally {
			pumping = false;
		}
	};

	return {
		jobs: [],
		defaultPreset: "custom",
		expandedId: null,
		addFiles: (files) => {
			const added: Job[] = [];
			let skipped = 0;
			for (const file of files) {
				const kind = detectKind(file);
				if (!kind) {
					skipped++;
					continue;
				}
				const presetId = resolvePreset(get().defaultPreset, kind);
				added.push({
					id: nanoid(),
					file,
					kind,
					previewUrl: kind === "image" ? URL.createObjectURL(file) : null,
					info: null,
					imageSize: null,
					probing: true,
					presetId,
					settings: settingsForPreset(presetId, kind),
					status: "idle",
					statusText: "Ready",
					progress: 0,
					result: null,
					resultName: "",
					error: null,
				});
			}
			if (skipped) toast.error(`${skipped} file${skipped > 1 ? "s" : ""} skipped`, { description: "Only images, video and audio can be converted." });
			set({ jobs: [...get().jobs, ...added] });
			for (const job of added) void probe(job);
		},
		setDefaultPreset: (defaultPreset) => set({ defaultPreset }),
		applyPresetToAll: (preset) => {
			set({
				defaultPreset: preset,
				jobs: get().jobs.map((job) => {
					if (job.status === "running") return job;
					const presetId = resolvePreset(preset, job.kind);
					return { ...job, presetId, settings: { ...settingsForPreset(presetId, job.kind), trimStart: job.settings.trimStart, trimEnd: job.settings.trimEnd }, status: "idle", result: null, statusText: "Ready" };
				}),
			});
		},
		setPreset: (id, presetId) => {
			const job = get().jobs.find((j) => j.id === id);
			if (!job) return;
			patch(id, {
				presetId,
				settings: { ...settingsForPreset(presetId, job.kind), trimStart: job.settings.trimStart, trimEnd: job.settings.trimEnd },
				status: job.status === "running" ? job.status : "idle",
				result: null,
				statusText: "Ready",
			});
		},
		updateSettings: (id, update) => {
			const job = get().jobs.find((j) => j.id === id);
			if (!job) return;
			const formatOnly = Object.keys(update).length === 1 && "format" in update;
			patch(id, {
				settings: { ...job.settings, ...update },
				// Changing just the format keeps the preset's other choices.
				presetId: formatOnly && job.presetId !== "custom" ? job.presetId : "custom",
				status: job.status === "running" ? job.status : "idle",
				result: null,
				statusText: "Ready",
			});
		},
		toggleExpanded: (id) => set({ expandedId: get().expandedId === id ? null : id }),
		remove: (id) => {
			controllers.get(id)?.abort();
			const job = get().jobs.find((j) => j.id === id);
			if (job?.previewUrl) URL.revokeObjectURL(job.previewUrl);
			set({ jobs: get().jobs.filter((j) => j.id !== id) });
		},
		clear: () => {
			for (const controller of controllers.values()) controller.abort();
			for (const job of get().jobs) if (job.previewUrl) URL.revokeObjectURL(job.previewUrl);
			set({ jobs: [], expandedId: null });
		},
		start: (ids) => {
			set({
				jobs: get().jobs.map((job) =>
					(ids ? ids.includes(job.id) : job.status !== "done") && job.status !== "running"
						? { ...job, status: "queued", statusText: "Queued", progress: 0, error: null }
						: job,
				),
			});
			void pump();
		},
		cancel: (id) => {
			const job = get().jobs.find((j) => j.id === id);
			if (job?.status === "queued") patch(id, { status: "canceled", statusText: "Canceled" });
			controllers.get(id)?.abort();
		},
		cancelAll: () => {
			set({
				jobs: get().jobs.map((job) => (job.status === "queued" ? { ...job, status: "canceled", statusText: "Canceled" } : job)),
			});
			for (const controller of controllers.values()) controller.abort();
		},
	};
});

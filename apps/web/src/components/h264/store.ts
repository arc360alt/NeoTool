"use client";

import { create } from "zustand";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import type { MediaInfo } from "@/lib/convert/media";
import { DEFAULT_H264_SETTINGS, isVideoFile, outputName, type H264Settings } from "@/lib/h264/plan";

export type JobStatus = "idle" | "queued" | "running" | "done" | "error" | "canceled";

export type H264Job = {
	id: string;
	file: File;
	info: MediaInfo | null;
	probing: boolean;
	status: JobStatus;
	statusText: string;
	progress: number;
	result: Blob | null;
	resultName: string;
	error: string | null;
};

type H264State = {
	jobs: H264Job[];
	settings: H264Settings;
	addFiles: (files: File[]) => void;
	updateSettings: (patch: Partial<H264Settings>) => void;
	remove: (id: string) => void;
	clear: () => void;
	start: (ids?: string[]) => void;
	cancel: (id: string) => void;
	cancelAll: () => void;
};

const controllers = new Map<string, AbortController>();

export const useH264 = create<H264State>((set, get) => {
	const patch = (id: string, update: Partial<H264Job>) =>
		set({ jobs: get().jobs.map((job) => (job.id === id ? { ...job, ...update } : job)) });

	const probe = async (job: H264Job) => {
		try {
			const { readMediaInfo } = await import("@/lib/convert/media");
			patch(job.id, { info: await readMediaInfo(job.file), probing: false });
		} catch {
			patch(job.id, { probing: false });
		}
	};

	let pumping = false;
	/** Runs queued jobs one at a time: video encoders are heavy. */
	const pump = async () => {
		if (pumping) return;
		pumping = true;
		try {
			for (;;) {
				const job = get().jobs.find((j) => j.status === "queued");
				if (!job) break;
				while (get().jobs.find((j) => j.id === job.id)?.probing) {
					await new Promise((r) => setTimeout(r, 100));
				}
				const current = get().jobs.find((j) => j.id === job.id);
				if (!current || current.status !== "queued") continue;
				const controller = new AbortController();
				controllers.set(job.id, controller);
				patch(job.id, { status: "running", progress: 0, statusText: "Starting…", error: null, result: null });
				try {
					const { convertToH264 } = await import("@/lib/h264/convert");
					const blob = await convertToH264({
						file: current.file,
						info: current.info,
						settings: get().settings,
						signal: controller.signal,
						onProgress: (progress) => patch(job.id, { progress }),
						onStatus: (statusText) => patch(job.id, { statusText }),
					});
					patch(job.id, {
						status: "done",
						progress: 1,
						statusText: "Ready for NeoCut",
						result: blob,
						resultName: outputName(current.file.name),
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
		settings: DEFAULT_H264_SETTINGS,
		addFiles: (files) => {
			const videos = files.filter(isVideoFile);
			const skipped = files.length - videos.length;
			if (skipped) {
				toast.error(`${skipped} file${skipped > 1 ? "s" : ""} skipped`, { description: "Only video files can be converted to H.264." });
			}
			const added: H264Job[] = videos.map((file) => ({
				id: nanoid(),
				file,
				info: null,
				probing: true,
				status: "idle",
				statusText: "Ready",
				progress: 0,
				result: null,
				resultName: "",
				error: null,
			}));
			set({ jobs: [...get().jobs, ...added] });
			for (const job of added) void probe(job);
		},
		// Applies to files converted from now on; finished files are kept.
		updateSettings: (update) => set({ settings: { ...get().settings, ...update } }),
		remove: (id) => {
			controllers.get(id)?.abort();
			set({ jobs: get().jobs.filter((j) => j.id !== id) });
		},
		clear: () => {
			for (const controller of controllers.values()) controller.abort();
			set({ jobs: [] });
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

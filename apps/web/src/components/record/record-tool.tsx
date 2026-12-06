"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import {
	Alert02Icon,
	Camera01Icon,
	ComputerIcon,
	Delete02Icon,
	Download01Icon,
	FileExportIcon,
	Mic01Icon,
	MusicNote01Icon,
	PauseIcon,
	PlayIcon,
	RecordIcon,
	StopIcon,
	VolumeHighIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Field, Panel } from "@/components/tool/panel";
import { RecentItems } from "@/components/tool/recent-items";
import { Spinner } from "@/components/ui/spinner";
import { useRecent } from "@/hooks/use-recent";
import { downloadBlob, formatBytes, formatDuration, timestampName } from "@/lib/files";
import { getBlob, putBlob, putRecent, setHandoff, trimRecent } from "@/lib/storage";
import { DEFAULT_BUBBLE, type Bubble, type BubbleShape } from "@/lib/record/bubble";
import { supportedFormats, type RecordingFormat } from "@/lib/record/mime";
import {
	mediaDuration,
	PermissionError,
	RecorderSession,
	trimRecording,
	videoThumbnail,
	type SourceOptions,
} from "@/lib/record/session";
import { cn } from "@/utils/ui";
import { BubbleOverlay } from "./bubble-overlay";
import { LevelMeters } from "./meters";
import { TrimBar } from "./trim-bar";

type Phase = "setup" | "starting" | "live" | "countdown" | "recording" | "paused" | "review";

type Recording = {
	id: string;
	blob: Blob;
	url: string;
	name: string;
	kind: "video" | "audio";
	duration: number;
};

type SavedRecording = { kind: "video" | "audio"; duration: number; type: string; name: string };

const KEEP_RECENT = 6;

export function RecordTool() {
	const router = useRouter();
	const support = useRef(RecorderSession.supported()).current;
	const [phase, setPhase] = useState<Phase>("setup");
	const [error, setError] = useState<string | null>(null);
	const [sources, setSources] = useState<SourceOptions>({
		screen: support.screen,
		camera: false,
		mic: true,
		systemAudio: true,
	});
	const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
	const [countdown, setCountdown] = useState(3);
	const [count, setCount] = useState(0);
	const [formatId, setFormatId] = useState<string>("");
	const [bubble, setBubble] = useState<Bubble>(DEFAULT_BUBBLE);
	const [elapsed, setElapsed] = useState(0);
	const [recording, setRecording] = useState<Recording | null>(null);
	const sessionRef = useRef<RecorderSession | null>(null);
	const previewHost = useRef<HTMLDivElement>(null);
	const timer = useRef({ startedAt: 0, accumulated: 0 });
	const recent = useRecent<SavedRecording>("record");

	const kind: "video" | "audio" = sources.screen || sources.camera ? "video" : "audio";
	const formats = supportedFormats(kind);
	const format: RecordingFormat | undefined = formats.find((f) => f.id === formatId) ?? formats[0];

	const refreshDevices = useCallback(async () => {
		try {
			setDevices(await navigator.mediaDevices.enumerateDevices());
		} catch {
			setDevices([]);
		}
	}, []);

	useEffect(() => {
		void refreshDevices();
		navigator.mediaDevices?.addEventListener?.("devicechange", refreshDevices);
		return () => navigator.mediaDevices?.removeEventListener?.("devicechange", refreshDevices);
	}, [refreshDevices]);

	useEffect(() => () => sessionRef.current?.dispose(), []);

	// Mount the live preview element.
	useEffect(() => {
		const host = previewHost.current;
		const preview = sessionRef.current?.preview;
		if (!host || !preview || !["live", "countdown", "recording", "paused"].includes(phase)) return;
		preview.className = "block size-full object-contain";
		if (sessionRef.current?.mode === "camera") preview.style.transform = "scaleX(-1)";
		host.replaceChildren(preview);
		return () => {
			host.replaceChildren();
		};
	}, [phase]);

	// Timer.
	useEffect(() => {
		if (phase !== "recording") return;
		const id = setInterval(() => {
			const t = timer.current;
			setElapsed(t.accumulated + (performance.now() - t.startedAt));
		}, 250);
		return () => clearInterval(id);
	}, [phase]);

	const updateBubble = (next: Bubble) => {
		setBubble(next);
		if (sessionRef.current) sessionRef.current.bubble = next;
	};

	const startSources = async () => {
		if (!support.recorder) return;
		setError(null);
		setPhase("starting");
		const session = new RecorderSession();
		session.bubble = bubble;
		try {
			await session.start(sources);
		} catch (err) {
			session.dispose();
			setError(err instanceof PermissionError ? err.message : `Couldn't start: ${(err as Error).message}`);
			setPhase("setup");
			return;
		}
		if (sources.screen && sources.systemAudio && !session.hasSystemAudio) {
			toast.message("No system audio", {
				description: "This browser or the surface you shared didn't provide audio. Share a tab with “Share tab audio” ticked, or a screen on Chrome for Windows/ChromeOS.",
			});
		}
		session.onEnded = () => void stopRecording();
		sessionRef.current = session;
		void refreshDevices(); // Labels become available after permission.
		setPhase("live");
	};

	const stopSources = () => {
		sessionRef.current?.dispose();
		sessionRef.current = null;
		setPhase("setup");
	};

	const beginRecording = async () => {
		const session = sessionRef.current;
		if (!session || !format) return;
		if (countdown > 0) {
			setPhase("countdown");
			for (let n = countdown; n > 0; n--) {
				setCount(n);
				await new Promise((r) => setTimeout(r, 1000));
				if (!sessionRef.current) return;
			}
		}
		try {
			session.record(format);
		} catch (err) {
			setError((err as Error).message);
			setPhase("live");
			return;
		}
		timer.current = { startedAt: performance.now(), accumulated: 0 };
		setElapsed(0);
		setPhase("recording");
	};

	const pause = () => {
		sessionRef.current?.pause();
		const t = timer.current;
		t.accumulated += performance.now() - t.startedAt;
		setElapsed(t.accumulated);
		setPhase("paused");
	};

	const resume = () => {
		sessionRef.current?.resume();
		timer.current.startedAt = performance.now();
		setPhase("recording");
	};

	const stopRecording = async () => {
		const session = sessionRef.current;
		if (!session) return;
		const sessionKind = session.mode === "audio" ? "audio" : "video";
		const blob = await session.stop();
		session.dispose();
		sessionRef.current = null;
		if (blob.size === 0) {
			setPhase("setup");
			return;
		}
		const url = URL.createObjectURL(blob);
		const duration = await mediaDuration(url, sessionKind);
		const ext = blob.type.includes("mp4") ? (sessionKind === "audio" ? "m4a" : "mp4") : blob.type.includes("ogg") ? "ogg" : "webm";
		const name = timestampName("recording", ext);
		const rec: Recording = { id: nanoid(), blob, url, name, kind: sessionKind, duration };
		setRecording(rec);
		setPhase("review");
		void saveRecording(rec);
	};

	const saveRecording = async (rec: Recording) => {
		try {
			const thumbnail = rec.kind === "video" ? await videoThumbnail(rec.url) : undefined;
			await putBlob(rec.id, rec.blob);
			const now = Date.now();
			await putRecent<SavedRecording>({
				id: rec.id,
				tool: "record",
				name: rec.name,
				createdAt: now,
				updatedAt: now,
				thumbnail,
				size: rec.blob.size,
				data: { kind: rec.kind, duration: rec.duration, type: rec.blob.type, name: rec.name },
			});
			await trimRecent("record", KEEP_RECENT);
			await recent.refresh();
		} catch {
			toast.error("Couldn't save the recording locally", { description: "Download it so you don't lose it." });
		}
	};

	const openSaved = async (id: string) => {
		const item = recent.items.find((i) => i.id === id);
		const blob = await getBlob(id);
		if (!item || !blob) {
			toast.error("That recording is no longer stored");
			return;
		}
		if (recording) URL.revokeObjectURL(recording.url);
		setRecording({ id, blob, url: URL.createObjectURL(blob), name: item.data.name, kind: item.data.kind, duration: item.data.duration });
		setPhase("review");
	};

	const discardReview = () => {
		if (recording) URL.revokeObjectURL(recording.url);
		setRecording(null);
		setPhase("setup");
	};

	const live = phase === "live" || phase === "countdown" || phase === "recording" || phase === "paused";
	const session = sessionRef.current;
	const frame = session?.videoSize() ?? { width: 16, height: 9 };

	if (!support.recorder) {
		return (
			<Notice>
				Recording isn't supported in this browser. Try a recent version of
				Chrome, Edge, Firefox or Safari on a computer.
			</Notice>
		);
	}

	return (
		<div className="flex flex-col gap-6">
			{error && <Notice>{error}</Notice>}

			{phase === "review" && recording ? (
				<Review
					recording={recording}
					onDiscard={discardReview}
					onConvert={async (file) => {
						await setHandoff("convert", [file]);
						router.push("/convert");
					}}
				/>
			) : (
				<div className="grid gap-6 lg:grid-cols-[1fr_320px]">
					<div className="flex flex-col gap-3">
						<div
							className="relative flex w-full items-center justify-center overflow-hidden rounded-xl border bg-black"
							style={{ aspectRatio: live && kind === "video" ? `${frame.width} / ${frame.height}` : "16 / 9" }}
						>
							{live && kind === "video" && <div ref={previewHost} className="absolute inset-0" />}
							{live && session?.mode === "composite" && (
								<BubbleOverlay bubble={bubble} frame={frame} onChange={updateBubble} />
							)}
							{live && kind === "audio" && (
								<div className="flex flex-col items-center gap-3 text-white/80">
									<HugeiconsIcon icon={MusicNote01Icon} className="size-10" />
									<span className="text-sm">Audio only</span>
								</div>
							)}
							{!live && (
								<div className="flex max-w-sm flex-col items-center gap-3 p-6 text-center text-white/80">
									{phase === "starting" ? (
										<>
											<Spinner className="size-6" />
											<span className="text-sm">Waiting for permission…</span>
										</>
									) : (
										<>
											<HugeiconsIcon icon={RecordIcon} className="size-10 text-red-500" />
											<span className="text-sm">
												Choose your sources, then start a preview. Nothing is
												recorded until you press Record.
											</span>
										</>
									)}
								</div>
							)}
							{phase === "countdown" && (
								<div className="absolute inset-0 flex items-center justify-center bg-black/50">
									<span key={count} className="animate-in zoom-in-50 fade-in text-8xl font-bold text-white duration-500">
										{count}
									</span>
								</div>
							)}
							{(phase === "recording" || phase === "paused") && (
								<div className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-black/70 px-3 py-1 text-sm font-semibold text-white tabular-nums">
									<span className={cn("size-2.5 rounded-full bg-red-500", phase === "recording" && "animate-pulse")} />
									{phase === "paused" ? "Paused" : "REC"} {formatDuration(elapsed / 1000)}
								</div>
							)}
						</div>

						<div className="flex flex-wrap items-center gap-2">
							{phase === "setup" || phase === "starting" ? (
								<Button size="lg" onClick={startSources} disabled={phase === "starting" || (!sources.screen && !sources.camera && !sources.mic)}>
									Start preview
								</Button>
							) : phase === "live" ? (
								<>
									<Button size="lg" className="bg-red-600 text-white hover:bg-red-600/90" onClick={beginRecording}>
										<span className="size-3 rounded-full bg-white" />
										Record
									</Button>
									<Button variant="outline" size="lg" onClick={stopSources}>
										Stop preview
									</Button>
								</>
							) : phase === "countdown" ? (
								<Button variant="outline" size="lg" onClick={stopSources}>
									Cancel
								</Button>
							) : (
								<>
									{phase === "recording" ? (
										<Button variant="outline" size="lg" onClick={pause}>
											<HugeiconsIcon icon={PauseIcon} />
											Pause
										</Button>
									) : (
										<Button variant="outline" size="lg" onClick={resume}>
											<HugeiconsIcon icon={PlayIcon} />
											Resume
										</Button>
									)}
									<Button size="lg" className="bg-red-600 text-white hover:bg-red-600/90" onClick={() => void stopRecording()}>
										<HugeiconsIcon icon={StopIcon} />
										Stop
									</Button>
								</>
							)}
							{live && session && <div className="ml-auto w-full sm:w-72"><LevelMeters meters={session.meters} /></div>}
						</div>
					</div>

					<div className="flex flex-col gap-4">
						<Panel title="Sources">
							<SourceToggle
								icon={ComputerIcon}
								label="Screen, window or tab"
								checked={sources.screen}
								disabled={!support.screen || phase !== "setup"}
								note={support.screen ? undefined : "Not supported on this device"}
								onChange={(screen) => setSources((s) => ({ ...s, screen }))}
							/>
							<SourceToggle
								icon={VolumeHighIcon}
								label="Tab / system audio"
								checked={sources.systemAudio && sources.screen}
								disabled={!sources.screen || phase !== "setup"}
								note="Chrome & Edge. Tick “share audio” in the picker."
								onChange={(systemAudio) => setSources((s) => ({ ...s, systemAudio }))}
							/>
							<SourceToggle
								icon={Camera01Icon}
								label="Webcam"
								checked={sources.camera}
								disabled={!support.camera || phase !== "setup"}
								onChange={(camera) => setSources((s) => ({ ...s, camera }))}
							/>
							{sources.camera && (
								<DeviceSelect
									kind="videoinput"
									devices={devices}
									value={sources.cameraId}
									disabled={phase !== "setup"}
									onChange={(cameraId) => setSources((s) => ({ ...s, cameraId }))}
								/>
							)}
							<SourceToggle
								icon={Mic01Icon}
								label="Microphone"
								checked={sources.mic}
								disabled={!support.camera || phase !== "setup"}
								onChange={(mic) => setSources((s) => ({ ...s, mic }))}
							/>
							{sources.mic && (
								<DeviceSelect
									kind="audioinput"
									devices={devices}
									value={sources.micId}
									disabled={phase !== "setup"}
									onChange={(micId) => setSources((s) => ({ ...s, micId }))}
								/>
							)}
						</Panel>

						{sources.screen && sources.camera && (
							<Panel title="Webcam bubble">
								<div className="flex gap-1">
									{(["circle", "rounded"] as BubbleShape[]).map((shape) => (
										<Button key={shape} size="sm" variant={bubble.shape === shape ? "secondary" : "ghost"} onClick={() => updateBubble({ ...bubble, shape })}>
											{shape === "circle" ? "Circle" : "Rounded square"}
										</Button>
									))}
								</div>
								<Field label="Size">
									<Slider min={0.1} max={0.6} step={0.01} value={[bubble.size]} onValueChange={([size]) => updateBubble({ ...bubble, size })} aria-label="Bubble size" />
								</Field>
								<label className="flex items-center gap-2 text-sm">
									<Switch checked={bubble.mirror} onCheckedChange={(mirror) => updateBubble({ ...bubble, mirror })} />
									Mirror webcam
								</label>
								<p className="text-muted-foreground text-xs">Drag the bubble in the preview to move it; drag its corner dot to resize.</p>
							</Panel>
						)}

						<Panel title="Recording">
							<Field label="Format">
								<Select value={format?.id ?? ""} onValueChange={setFormatId} disabled={phase !== "setup" && phase !== "live"}>
									<SelectTrigger className="h-9 w-full">
										<SelectValue placeholder="Not supported" />
									</SelectTrigger>
									<SelectContent>
										{formats.map((f) => (
											<SelectItem key={f.id} value={f.id}>
												{f.label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</Field>
							<Field label="Countdown">
								<div className="flex gap-1">
									{[0, 3, 5].map((n) => (
										<Button key={n} size="sm" variant={countdown === n ? "secondary" : "ghost"} onClick={() => setCountdown(n)}>
											{n === 0 ? "Off" : `${n}s`}
										</Button>
									))}
								</div>
							</Field>
						</Panel>
					</div>
				</div>
			)}

			<Panel title="Recent recordings">
				<RecentItems
					items={recent.items}
					empty={`Your last ${KEEP_RECENT} recordings are kept in this browser.`}
					onOpen={(item) => void openSaved(item.id)}
					onDelete={(item) => void recent.remove(item.id)}
					renderThumb={() => <HugeiconsIcon icon={MusicNote01Icon} className="text-muted-foreground size-6" />}
					meta={(item) => `${formatDuration(item.data.duration)} · ${formatBytes(item.size ?? 0)}`}
				/>
			</Panel>
		</div>
	);
}

function Review({
	recording,
	onDiscard,
	onConvert,
}: {
	recording: Recording;
	onDiscard: () => void;
	onConvert: (file: File) => void;
}) {
	const media = useRef<HTMLVideoElement & HTMLAudioElement>(null);
	const [range, setRange] = useState<[number, number]>([0, recording.duration]);
	const [current, setCurrent] = useState(0);
	const [busy, setBusy] = useState(false);
	const trimmed = range[0] > 0.05 || range[1] < recording.duration - 0.05;

	useEffect(() => setRange([0, recording.duration]), [recording]);

	const output = async (): Promise<File> => {
		const type = recording.blob.type;
		if (!trimmed) return new File([recording.blob], recording.name, { type });
		const blob = await trimRecording(recording.blob, range[0], range[1]);
		return new File([blob], recording.name.replace(/(\.\w+)$/, "-trimmed$1"), { type });
	};

	const run = async (action: (file: File) => void) => {
		setBusy(true);
		try {
			action(await output());
		} catch (error) {
			toast.error("Couldn't trim the recording", { description: (error as Error).message });
		} finally {
			setBusy(false);
		}
	};

	const Media = recording.kind === "video" ? "video" : "audio";

	return (
		<Panel
			title={recording.name}
			actions={<span className="text-muted-foreground text-xs">{formatBytes(recording.blob.size)}</span>}
		>
			<Media
				ref={media}
				src={recording.url}
				controls
				playsInline
				className={cn("w-full rounded-lg", recording.kind === "video" && "max-h-[60vh] bg-black")}
				onTimeUpdate={(event) => {
					const t = event.currentTarget.currentTime;
					setCurrent(t);
					if (trimmed && t > range[1]) event.currentTarget.pause();
				}}
				onPlay={(event) => {
					const el = event.currentTarget;
					if (el.currentTime < range[0] || el.currentTime >= range[1] - 0.05) el.currentTime = range[0];
				}}
			/>
			{recording.duration > 0 && (
				<TrimBar
					duration={recording.duration}
					start={range[0]}
					end={range[1]}
					current={current}
					onChange={(s, e) => setRange([s, e])}
					onSeek={(t) => {
						if (media.current) media.current.currentTime = t;
					}}
				/>
			)}
			<div className="flex flex-wrap gap-2">
				<Button disabled={busy} onClick={() => run((file) => downloadBlob(file, file.name))}>
					{busy ? <Spinner /> : <HugeiconsIcon icon={Download01Icon} />}
					Download{trimmed ? " trimmed" : ""}
				</Button>
				<Button variant="outline" disabled={busy} onClick={() => run(onConvert)}>
					<HugeiconsIcon icon={FileExportIcon} />
					Convert / compress
				</Button>
				<Button variant="ghost" className="ml-auto" onClick={onDiscard}>
					<HugeiconsIcon icon={Delete02Icon} />
					New recording
				</Button>
			</div>
		</Panel>
	);
}

function SourceToggle({
	icon,
	label,
	checked,
	disabled,
	note,
	onChange,
}: {
	icon: typeof Mic01Icon;
	label: string;
	checked: boolean;
	disabled?: boolean;
	note?: string;
	onChange: (checked: boolean) => void;
}) {
	return (
		<label className={cn("flex items-center gap-3", disabled && "opacity-60")}>
			<HugeiconsIcon icon={icon} className="text-muted-foreground size-4 shrink-0" />
			<span className="flex flex-1 flex-col">
				<span className="text-sm">{label}</span>
				{note && <span className="text-muted-foreground text-xs">{note}</span>}
			</span>
			<Switch checked={checked} disabled={disabled} onCheckedChange={onChange} />
		</label>
	);
}

function DeviceSelect({
	kind,
	devices,
	value,
	disabled,
	onChange,
}: {
	kind: MediaDeviceKind;
	devices: MediaDeviceInfo[];
	value?: string;
	disabled?: boolean;
	onChange: (id: string | undefined) => void;
}) {
	const list = devices.filter((d) => d.kind === kind && d.deviceId);
	return (
		<Select value={value ?? "default"} onValueChange={(v) => onChange(v === "default" ? undefined : v)} disabled={disabled}>
			<SelectTrigger className="h-8 w-full" aria-label={kind === "videoinput" ? "Camera" : "Microphone"}>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				<SelectItem value="default">Default {kind === "videoinput" ? "camera" : "microphone"}</SelectItem>
				{list.map((d, i) =>
					d.deviceId === "default" ? null : (
						<SelectItem key={d.deviceId} value={d.deviceId}>
							{d.label || `${kind === "videoinput" ? "Camera" : "Microphone"} ${i + 1}`}
						</SelectItem>
					),
				)}
			</SelectContent>
		</Select>
	);
}

function Notice({ children }: { children: React.ReactNode }) {
	return (
		<div className="border-destructive/40 bg-destructive/5 text-destructive flex items-start gap-3 rounded-lg border p-4 text-sm">
			<HugeiconsIcon icon={Alert02Icon} className="mt-0.5 size-4 shrink-0" />
			<div>{children}</div>
		</div>
	);
}

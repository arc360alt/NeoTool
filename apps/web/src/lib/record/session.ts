/**
 * A recording session: acquires screen/camera/mic streams, mixes audio,
 * composites a webcam bubble over the screen on a canvas when both are on,
 * and records the result with MediaRecorder.
 */
import { bubbleRect, coverCrop, DEFAULT_BUBBLE, type Bubble } from "./bubble";
import { recordingBitrate, type RecordingFormat } from "./mime";

export type SourceOptions = {
	screen: boolean;
	camera: boolean;
	mic: boolean;
	systemAudio: boolean;
	cameraId?: string;
	micId?: string;
};

export type Meter = { label: string; analyser: AnalyserNode };

export type SessionMode = "composite" | "screen" | "camera" | "audio";

const FPS = 30;

/** Messages from a worker aren't throttled in background tabs, unlike rAF. */
function createTicker(fps: number, onTick: () => void): () => void {
	const code = `let t;onmessage=(e)=>{clearInterval(t);if(e.data>0)t=setInterval(()=>postMessage(0),e.data)}`;
	const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
	const worker = new Worker(url);
	worker.onmessage = onTick;
	worker.postMessage(1000 / fps);
	return () => {
		worker.postMessage(0);
		worker.terminate();
		URL.revokeObjectURL(url);
	};
}

function playVideo(stream: MediaStream): Promise<HTMLVideoElement> {
	const video = document.createElement("video");
	video.muted = true;
	video.playsInline = true;
	video.srcObject = stream;
	return video.play().then(() => video);
}

export class PermissionError extends Error {}

/** Turns getUserMedia/getDisplayMedia failures into readable messages. */
export function describeMediaError(error: unknown, what: string): string {
	const name = (error as DOMException)?.name;
	switch (name) {
		case "NotAllowedError":
		case "SecurityError":
			return `Permission to use your ${what} was denied. Allow it in the browser's address bar, then try again.`;
		case "NotFoundError":
		case "OverconstrainedError":
			return `No ${what} was found. Check it's connected and not disabled.`;
		case "NotReadableError":
		case "AbortError":
			return `Your ${what} is busy or blocked by another app.`;
		case "NotSupportedError":
		case "TypeError":
			return `This browser can't capture your ${what}.`;
		default:
			return `Couldn't start your ${what}: ${(error as Error)?.message ?? String(error)}`;
	}
}

export class RecorderSession {
	screenStream: MediaStream | null = null;
	cameraStream: MediaStream | null = null;
	micStream: MediaStream | null = null;
	meters: Meter[] = [];
	mode: SessionMode = "audio";
	/** Element to show as the live preview. */
	preview: HTMLCanvasElement | HTMLVideoElement | null = null;
	bubble: Bubble = { ...DEFAULT_BUBBLE };
	onEnded: (() => void) | null = null;
	hasSystemAudio = false;

	private audioContext: AudioContext | null = null;
	private mixed: MediaStream | null = null;
	private canvas: HTMLCanvasElement | null = null;
	private stopTicker: (() => void) | null = null;
	private screenVideo: HTMLVideoElement | null = null;
	private cameraVideo: HTMLVideoElement | null = null;
	private recorder: MediaRecorder | null = null;
	private chunks: Blob[] = [];

	static supported() {
		return {
			recorder: typeof window !== "undefined" && typeof MediaRecorder !== "undefined",
			screen: typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia,
			camera: typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia,
		};
	}

	/** Must be called from a user gesture (getDisplayMedia needs one). */
	async start(options: SourceOptions): Promise<void> {
		if (options.screen) {
			try {
				this.screenStream = await navigator.mediaDevices.getDisplayMedia({
					video: { frameRate: { ideal: FPS, max: 60 } },
					audio: options.systemAudio
						? { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
						: false,
					// Chrome hints: offer the current tab and system audio.
					...({ selfBrowserSurface: "include", systemAudio: "include", surfaceSwitching: "include" } as object),
				});
			} catch (error) {
				throw new PermissionError(describeMediaError(error, "screen"));
			}
			this.screenStream.getVideoTracks()[0]?.addEventListener("ended", () => this.onEnded?.());
			this.hasSystemAudio = this.screenStream.getAudioTracks().length > 0;
		}
		if (options.camera) {
			try {
				this.cameraStream = await navigator.mediaDevices.getUserMedia({
					video: {
						deviceId: options.cameraId ? { exact: options.cameraId } : undefined,
						width: { ideal: 1280 },
						height: { ideal: 720 },
					},
				});
			} catch (error) {
				this.dispose();
				throw new PermissionError(describeMediaError(error, "camera"));
			}
		}
		if (options.mic) {
			try {
				this.micStream = await navigator.mediaDevices.getUserMedia({
					audio: {
						deviceId: options.micId ? { exact: options.micId } : undefined,
						echoCancellation: true,
						noiseSuppression: true,
					},
				});
			} catch (error) {
				this.dispose();
				throw new PermissionError(describeMediaError(error, "microphone"));
			}
		}
		await this.setupAudio();
		await this.setupVideo();
	}

	private async setupAudio() {
		const sources: { label: string; stream: MediaStream }[] = [];
		if (this.micStream) sources.push({ label: "Microphone", stream: this.micStream });
		if (this.screenStream?.getAudioTracks().length) {
			sources.push({ label: "System audio", stream: new MediaStream(this.screenStream.getAudioTracks()) });
		}
		if (sources.length === 0) return;
		const ctx = new AudioContext();
		await ctx.resume().catch(() => {});
		this.audioContext = ctx;
		const destination = ctx.createMediaStreamDestination();
		for (const { label, stream } of sources) {
			const node = ctx.createMediaStreamSource(stream);
			const analyser = ctx.createAnalyser();
			analyser.fftSize = 1024;
			node.connect(analyser);
			node.connect(destination);
			this.meters.push({ label, analyser });
		}
		this.mixed = destination.stream;
	}

	private async setupVideo() {
		if (this.screenStream && this.cameraStream) {
			this.mode = "composite";
			const [screen, camera] = await Promise.all([playVideo(this.screenStream), playVideo(this.cameraStream)]);
			this.screenVideo = screen;
			this.cameraVideo = camera;
			const settings = this.screenStream.getVideoTracks()[0].getSettings();
			let width = settings.width || screen.videoWidth || 1920;
			let height = settings.height || screen.videoHeight || 1080;
			// Cap at 1080p so encoding keeps up.
			const scale = Math.min(1, 1920 / width, 1080 / height);
			width = Math.round((width * scale) / 2) * 2;
			height = Math.round((height * scale) / 2) * 2;
			const canvas = document.createElement("canvas");
			canvas.width = width;
			canvas.height = height;
			this.canvas = canvas;
			this.preview = canvas;
			this.draw();
			this.stopTicker = createTicker(FPS, () => this.draw());
		} else if (this.screenStream) {
			this.mode = "screen";
			this.preview = await playVideo(this.screenStream);
		} else if (this.cameraStream) {
			this.mode = "camera";
			this.preview = await playVideo(this.cameraStream);
		} else {
			this.mode = "audio";
		}
	}

	private draw() {
		const canvas = this.canvas;
		const ctx = canvas?.getContext("2d");
		const screen = this.screenVideo;
		const camera = this.cameraVideo;
		if (!canvas || !ctx || !screen) return;
		const W = canvas.width;
		const H = canvas.height;
		ctx.fillStyle = "#000";
		ctx.fillRect(0, 0, W, H);
		if (screen.videoWidth) {
			// Letterbox if the shared surface changes shape mid-recording.
			const s = Math.min(W / screen.videoWidth, H / screen.videoHeight);
			const w = screen.videoWidth * s;
			const h = screen.videoHeight * s;
			ctx.drawImage(screen, (W - w) / 2, (H - h) / 2, w, h);
		}
		if (camera?.videoWidth) {
			const { x, y, size } = bubbleRect(this.bubble, W, H);
			const crop = coverCrop(camera.videoWidth, camera.videoHeight);
			ctx.save();
			ctx.beginPath();
			if (this.bubble.shape === "circle") {
				ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
			} else {
				ctx.roundRect(x, y, size, size, size * 0.18);
			}
			ctx.closePath();
			ctx.save();
			ctx.clip();
			if (this.bubble.mirror) {
				ctx.translate(x + size, y);
				ctx.scale(-1, 1);
				ctx.drawImage(camera, crop.sx, crop.sy, crop.side, crop.side, 0, 0, size, size);
			} else {
				ctx.drawImage(camera, crop.sx, crop.sy, crop.side, crop.side, x, y, size, size);
			}
			ctx.restore();
			ctx.lineWidth = Math.max(2, size * 0.02);
			ctx.strokeStyle = "rgba(255,255,255,0.9)";
			ctx.stroke();
			ctx.restore();
		}
	}

	/** The stream that gets recorded. */
	private outputStream(): MediaStream {
		const tracks: MediaStreamTrack[] = [];
		if (this.mode === "composite" && this.canvas) {
			tracks.push(...this.canvas.captureStream(FPS).getVideoTracks());
		} else if (this.mode === "screen" && this.screenStream) {
			tracks.push(...this.screenStream.getVideoTracks());
		} else if (this.mode === "camera" && this.cameraStream) {
			tracks.push(...this.cameraStream.getVideoTracks());
		}
		if (this.mixed) tracks.push(...this.mixed.getAudioTracks());
		return new MediaStream(tracks);
	}

	videoSize(): { width: number; height: number } {
		if (this.canvas) return { width: this.canvas.width, height: this.canvas.height };
		const track = (this.screenStream ?? this.cameraStream)?.getVideoTracks()[0];
		const s = track?.getSettings();
		return { width: s?.width ?? 1280, height: s?.height ?? 720 };
	}

	record(format: RecordingFormat) {
		const stream = this.outputStream();
		if (stream.getTracks().length === 0) throw new Error("Nothing to record. Turn on a source first.");
		const { width, height } = this.videoSize();
		const hasVideo = stream.getVideoTracks().length > 0;
		this.chunks = [];
		this.recorder = new MediaRecorder(stream, {
			mimeType: format.mime,
			...(hasVideo && { videoBitsPerSecond: recordingBitrate(width, height, FPS) }),
			audioBitsPerSecond: 160_000,
		});
		this.recorder.ondataavailable = (event) => {
			if (event.data.size > 0) this.chunks.push(event.data);
		};
		this.recorder.start(1000);
	}

	pause() {
		if (this.recorder?.state === "recording") this.recorder.pause();
	}

	resume() {
		if (this.recorder?.state === "paused") this.recorder.resume();
	}

	/** Stops recording and resolves with the file. */
	stop(): Promise<Blob> {
		const recorder = this.recorder;
		if (!recorder || recorder.state === "inactive") {
			return Promise.resolve(new Blob(this.chunks));
		}
		return new Promise((resolve) => {
			recorder.onstop = () => {
				const type = recorder.mimeType.split(";")[0] || "video/webm";
				resolve(new Blob(this.chunks, { type }));
			};
			recorder.stop();
		});
	}

	dispose() {
		this.stopTicker?.();
		this.stopTicker = null;
		if (this.recorder && this.recorder.state !== "inactive") this.recorder.stop();
		for (const stream of [this.screenStream, this.cameraStream, this.micStream, this.mixed]) {
			for (const track of stream?.getTracks() ?? []) track.stop();
		}
		void this.audioContext?.close().catch(() => {});
		this.screenStream = this.cameraStream = this.micStream = this.mixed = null;
		this.audioContext = null;
		this.meters = [];
		this.preview = null;
		this.canvas = null;
		this.screenVideo = this.cameraVideo = null;
	}
}

/** Reads the duration of a recording. MediaRecorder WebM files report Infinity until seeked. */
export function mediaDuration(url: string, kind: "video" | "audio"): Promise<number> {
	return new Promise((resolve) => {
		const el = document.createElement(kind);
		el.preload = "metadata";
		el.muted = true;
		const done = (value: number) => {
			el.removeAttribute("src");
			el.load();
			resolve(value);
		};
		el.onloadedmetadata = () => {
			if (Number.isFinite(el.duration)) return done(el.duration);
			el.ontimeupdate = () => {
				el.ontimeupdate = null;
				done(Number.isFinite(el.duration) ? el.duration : el.currentTime);
			};
			el.currentTime = 1e9;
		};
		el.onerror = () => done(0);
		el.src = url;
	});
}

/** A small JPEG thumbnail from the first second of a video. */
export function videoThumbnail(url: string): Promise<string | undefined> {
	return new Promise((resolve) => {
		const video = document.createElement("video");
		video.muted = true;
		video.preload = "auto";
		video.playsInline = true;
		const fail = () => resolve(undefined);
		video.onerror = fail;
		video.onloadeddata = () => {
			video.currentTime = Math.min(0.5, video.duration || 0.5);
		};
		video.onseeked = () => {
			const canvas = document.createElement("canvas");
			const scale = 320 / Math.max(1, video.videoWidth);
			canvas.width = 320;
			canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
			const ctx = canvas.getContext("2d");
			if (!ctx) return fail();
			ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
			resolve(canvas.toDataURL("image/jpeg", 0.7));
			video.removeAttribute("src");
			video.load();
		};
		video.src = url;
		setTimeout(fail, 5000);
	});
}

/** Cuts a recording to [start, end] seconds with mediabunny, keeping the container. */
export async function trimRecording(blob: Blob, start: number, end: number): Promise<Blob> {
	const { Input, Output, Conversion, ALL_FORMATS, BlobSource, BufferTarget, Mp4OutputFormat, WebMOutputFormat, OggOutputFormat } =
		await import("mediabunny");
	const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
	const target = new BufferTarget();
	const type = blob.type || "video/webm";
	const format = type.includes("mp4")
		? new Mp4OutputFormat({ fastStart: "in-memory" })
		: type.includes("ogg")
			? new OggOutputFormat()
			: new WebMOutputFormat();
	const output = new Output({ format, target });
	try {
		const conversion = await Conversion.init({ input, output, trim: { start, end }, showWarnings: false });
		if (!conversion.isValid) throw new Error("This recording can't be trimmed in this browser");
		await conversion.execute();
	} finally {
		input.dispose();
	}
	if (!target.buffer) throw new Error("Trimming produced no output");
	return new Blob([target.buffer], { type });
}

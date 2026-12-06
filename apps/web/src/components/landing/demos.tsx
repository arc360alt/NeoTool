import type { CSSProperties } from "react";
import styles from "./demos.module.css";

export function RecordDemo() {
	return (
		<div className="relative h-full w-full">
			<div className="bg-background absolute inset-3 overflow-hidden rounded-md border">
				<div className="flex h-4 items-center gap-1 border-b px-2">
					<span className="bg-muted size-1.5 rounded-full" />
					<span className="bg-muted size-1.5 rounded-full" />
					<span className="bg-muted size-1.5 rounded-full" />
				</div>
				<div className="flex flex-col gap-1.5 p-3">
					<div className="bg-muted h-1.5 w-2/3 rounded-full" />
					<div className="bg-muted h-1.5 w-1/2 rounded-full" />
					<div className="bg-muted h-1.5 w-3/5 rounded-full" />
				</div>
				<div
					className={`${styles.bubble} absolute right-3 bottom-3 size-11 rounded-full border-2 border-white/80 bg-gradient-to-br from-sky-400 to-fuchsia-500 shadow-lg`}
				/>
			</div>
			<div className="bg-background/90 absolute top-5 left-5 flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wider">
				<span className="relative flex size-2">
					<span className={`${styles.recRing} absolute inset-0 rounded-full bg-red-500`} />
					<span className={`${styles.recDot} relative size-2 rounded-full bg-red-500`} />
				</span>
				REC
			</div>
		</div>
	);
}

const PALETTES = [
	["#0ea5e9", "#22c55e", "#f97316", "#a855f7"],
	["#38bdf8", "#facc15", "#ef4444", "#14b8a6"],
	["#7dd3fc", "#fb7185", "#4ade80", "#6366f1"],
	["#0284c7", "#f472b6", "#fde047", "#2dd4bf"],
	["#0c4a6e", "#c084fc", "#fb923c", "#a3e635"],
];

export function PaletteDemo() {
	return (
		<div className="flex h-full w-full items-center justify-center p-5">
			<div className="flex h-full w-full overflow-hidden rounded-lg border">
				{PALETTES.map((colors, i) => (
					<div
						key={colors[0]}
						data-locked={i === 0}
						className={`${styles.swatch} relative flex-1`}
						style={
							{
								background: colors[0],
								"--c0": colors[0],
								"--c1": colors[1],
								"--c2": colors[2],
								"--c3": colors[3],
								animationDelay: `${i * -0.35}s`,
							} as CSSProperties
						}
					>
						{i === 0 && (
							<span className="absolute bottom-2 left-1/2 size-2 -translate-x-1/2 rounded-sm bg-white/90" />
						)}
					</div>
				))}
			</div>
		</div>
	);
}

const FORMATS = ["MOV", "MP4", "WEBP", "GIF"];

export function ConvertDemo() {
	return (
		<div className="flex h-full w-full items-center justify-center gap-4 p-5">
			<div className="bg-background relative flex h-24 w-20 flex-col items-center justify-end rounded-md border pb-3 shadow-sm">
				<span className="bg-accent absolute top-0 right-0 size-5 rounded-bl-md border-b border-l" />
				<div className="relative h-6 w-14">
					{FORMATS.map((format, i) => (
						<span
							key={format}
							className={`${styles.badge} bg-primary text-primary-foreground absolute inset-0 flex items-center justify-center rounded text-[11px] font-bold tracking-wide`}
							style={{ animationDelay: `${i * 2}s` }}
						>
							{format}
						</span>
					))}
				</div>
			</div>
			<div className="flex w-24 flex-col gap-2">
				<div className="bg-accent h-1.5 overflow-hidden rounded-full">
					<div className={`${styles.progress} bg-primary h-full w-full rounded-full`} />
				</div>
				<div className="text-muted-foreground flex justify-between text-[10px]">
					<span>24 MB</span>
					<span className="text-foreground font-semibold">6 MB</span>
				</div>
			</div>
		</div>
	);
}

function ClipCard({ label, muted = false }: { label: string; muted?: boolean }) {
	return (
		<div className="bg-background flex h-20 w-24 flex-col overflow-hidden rounded-md border shadow-sm">
			<div className="flex flex-1 gap-0.5 bg-black/80 p-1">
				{[0, 1, 2].map((i) => (
					<span key={i} className="flex-1 rounded-[2px] bg-white/15" />
				))}
			</div>
			<span
				className={`flex h-6 items-center justify-center text-[11px] font-bold tracking-wide ${muted ? "text-muted-foreground" : "bg-primary text-primary-foreground"}`}
			>
				{label}
			</span>
		</div>
	);
}

export function H264Demo() {
	return (
		<div className="flex h-full w-full items-center justify-center gap-3 p-5">
			<ClipCard label="HEVC" muted />
			<div className="flex w-16 flex-col gap-2">
				<div className="bg-accent h-1.5 overflow-hidden rounded-full">
					<div className={`${styles.progress} bg-primary h-full w-full rounded-full`} />
				</div>
				<span className="text-muted-foreground text-center text-[10px]">for NeoCut</span>
			</div>
			<ClipCard label="H.264" />
		</div>
	);
}

export function FontDemo() {
	return (
		<div className="flex h-full w-full items-center justify-center p-4">
			<svg viewBox="0 0 120 80" className="h-full max-h-36 w-auto" aria-hidden>
				<line x1="4" x2="116" y1="66" y2="66" className="stroke-sky-500/50" strokeDasharray="2 2" />
				<line x1="4" x2="116" y1="14" y2="14" className="stroke-muted-foreground/30" strokeDasharray="2 2" />
				<line x1="4" x2="116" y1="36" y2="36" className="stroke-muted-foreground/30" strokeDasharray="2 2" />
				<path d="M10 66 L28 14 H36 L54 66 H45 L41 54 H23 L19 66 Z M26 46 H38 L32 27 Z" className="fill-foreground/90" fillRule="evenodd" />
				<path
					d="M86 36 C 72 36 64 44 64 52 C 64 61 71 67 80 67 C 87 67 92 63 94 58 L94 66 H102 V48 C102 40 96 34 86 34 Z"
					className="fill-foreground/15 stroke-foreground"
					strokeWidth="1"
				/>
				<g className={styles.handle}>
					<line x1="62" y1="44" x2="74" y2="34" className="stroke-sky-500" strokeWidth="0.8" />
					<circle cx="74" cy="34" r="2" className="fill-background stroke-sky-500" strokeWidth="0.8" />
				</g>
				{[
					[86, 34],
					[64, 52],
					[80, 67],
					[94, 58],
					[102, 66],
					[102, 48],
				].map(([x, y]) => (
					<rect key={`${x}-${y}`} x={x - 1.8} y={y - 1.8} width="3.6" height="3.6" className="fill-background stroke-foreground" strokeWidth="0.8" />
				))}
				<circle cx="62" cy="44" r="2.2" className="fill-sky-500" />
			</svg>
		</div>
	);
}

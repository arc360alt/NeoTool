/** File picking, drag-and-drop, download and ZIP helpers shared by every tool. */

export function pickFiles({
	accept,
	multiple = false,
}: {
	accept?: string;
	multiple?: boolean;
} = {}): Promise<File[]> {
	return new Promise((resolve) => {
		const input = document.createElement("input");
		input.type = "file";
		if (accept) input.accept = accept;
		input.multiple = multiple;
		input.style.display = "none";
		document.body.appendChild(input);
		const done = () => {
			resolve(Array.from(input.files ?? []));
			input.remove();
		};
		input.addEventListener("change", done, { once: true });
		input.addEventListener("cancel", done, { once: true });
		input.click();
	});
}

/** Files from a drop or paste event, filtered by an `accept`-style list. */
export function filesFromDataTransfer(
	data: DataTransfer | null,
	accept?: string,
): File[] {
	if (!data) return [];
	const files = Array.from(data.files);
	return accept ? files.filter((file) => matchesAccept(file, accept)) : files;
}

export function matchesAccept(file: File, accept: string): boolean {
	const rules = accept
		.split(",")
		.map((rule) => rule.trim().toLowerCase())
		.filter(Boolean);
	if (rules.length === 0) return true;
	const name = file.name.toLowerCase();
	const type = file.type.toLowerCase();
	return rules.some((rule) => {
		if (rule.startsWith(".")) return name.endsWith(rule);
		if (rule.endsWith("/*")) return type.startsWith(rule.slice(0, -1));
		return type === rule;
	});
}

export function downloadBlob(blob: Blob, filename: string): void {
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function downloadText(
	text: string,
	filename: string,
	type = "text/plain",
): void {
	downloadBlob(new Blob([text], { type }), filename);
}

export type ZipEntry = { name: string; data: Blob | Uint8Array | string };

/** Bundles files into a ZIP. Already-compressed media is stored, not deflated. */
export async function zipFiles(entries: ZipEntry[]): Promise<Blob> {
	const { zip } = await import("fflate");
	const names = uniqueNames(entries.map((entry) => entry.name));
	const files: Record<string, [Uint8Array, { level: 0 | 6 }]> = {};
	for (const [i, entry] of entries.entries()) {
		const bytes =
			typeof entry.data === "string"
				? new TextEncoder().encode(entry.data)
				: entry.data instanceof Uint8Array
					? entry.data
					: new Uint8Array(await entry.data.arrayBuffer());
		files[names[i]] = [bytes, { level: isCompressed(names[i]) ? 0 : 6 }];
	}
	return new Promise((resolve, reject) => {
		zip(files, (error, out) => {
			if (error) reject(error);
			else resolve(new Blob([out as BlobPart], { type: "application/zip" }));
		});
	});
}

const COMPRESSED = /\.(png|jpe?g|webp|avif|gif|mp4|webm|mov|mkv|mp3|ogg|opus|m4a|aac|woff2?|zip)$/i;

function isCompressed(name: string): boolean {
	return COMPRESSED.test(name);
}

/** Makes duplicate names unique: `a.png`, `a (2).png`, … */
export function uniqueNames(names: string[]): string[] {
	const seen = new Map<string, number>();
	return names.map((name) => {
		const key = name.toLowerCase();
		const count = seen.get(key) ?? 0;
		seen.set(key, count + 1);
		if (count === 0) return name;
		const { base, ext } = splitExtension(name);
		return `${base} (${count + 1})${ext}`;
	});
}

export function splitExtension(name: string): { base: string; ext: string } {
	const dot = name.lastIndexOf(".");
	if (dot <= 0) return { base: name, ext: "" };
	return { base: name.slice(0, dot), ext: name.slice(dot) };
}

export function replaceExtension(name: string, ext: string): string {
	return `${splitExtension(name).base}.${ext.replace(/^\./, "")}`;
}

export function formatBytes(bytes: number): string {
	if (!Number.isFinite(bytes)) return "–";
	if (bytes < 1024) return `${bytes} B`;
	const units = ["KB", "MB", "GB"];
	let value = bytes / 1024;
	let unit = 0;
	while (value >= 1024 && unit < units.length - 1) {
		value /= 1024;
		unit++;
	}
	return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[unit]}`;
}

export function formatDuration(seconds: number): string {
	if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
	const s = Math.floor(seconds % 60);
	const m = Math.floor(seconds / 60) % 60;
	const h = Math.floor(seconds / 3600);
	const pad = (n: number) => n.toString().padStart(2, "0");
	return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function timestampName(prefix: string, ext: string): string {
	const d = new Date();
	const pad = (n: number) => n.toString().padStart(2, "0");
	return `${prefix}-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.${ext}`;
}

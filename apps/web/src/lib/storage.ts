/**
 * IndexedDB storage shared by every tool.
 *
 * - `recent`: saved work per tool (palettes, recordings, font projects), each
 *   with an optional thumbnail data URL and a JSON-friendly payload.
 * - `blobs`: large binary data (recordings, font files) referenced by id.
 * - `handoff`: files passed from one tool to another (e.g. Recorder → Converter).
 */
import type { DBSchema, IDBPDatabase } from "idb";
import type { ToolId } from "@/site/tools";

export type RecentItem<T = unknown> = {
	id: string;
	tool: ToolId;
	name: string;
	createdAt: number;
	updatedAt: number;
	thumbnail?: string;
	/** Bytes of any blob stored alongside, for display. */
	size?: number;
	data: T;
};

type HandoffRecord = { key: string; files: File[]; createdAt: number };

interface NeoToolDB extends DBSchema {
	recent: {
		key: string;
		value: RecentItem;
		indexes: { tool: ToolId };
	};
	blobs: { key: string; value: Blob };
	handoff: { key: string; value: HandoffRecord };
}

let dbPromise: Promise<IDBPDatabase<NeoToolDB>> | null = null;

function getDB(): Promise<IDBPDatabase<NeoToolDB>> {
	if (!dbPromise) {
		dbPromise = import("idb").then(({ openDB }) =>
			openDB<NeoToolDB>("neotool", 1, {
				upgrade(db) {
					const recent = db.createObjectStore("recent", { keyPath: "id" });
					recent.createIndex("tool", "tool");
					db.createObjectStore("blobs");
					db.createObjectStore("handoff", { keyPath: "key" });
				},
			}),
		);
	}
	return dbPromise;
}

export async function listRecent<T>(tool: ToolId): Promise<RecentItem<T>[]> {
	const db = await getDB();
	const items = (await db.getAllFromIndex("recent", "tool", tool)) as RecentItem<T>[];
	return items.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getRecent<T>(id: string): Promise<RecentItem<T> | undefined> {
	const db = await getDB();
	return (await db.get("recent", id)) as RecentItem<T> | undefined;
}

export async function putRecent<T>(item: RecentItem<T>): Promise<void> {
	const db = await getDB();
	await db.put("recent", item as RecentItem);
}

/** Deletes an item and the blob stored under the same id, if any. */
export async function deleteRecent(id: string): Promise<void> {
	const db = await getDB();
	const tx = db.transaction(["recent", "blobs"], "readwrite");
	await Promise.all([
		tx.objectStore("recent").delete(id),
		tx.objectStore("blobs").delete(id),
		tx.done,
	]);
}

/** Keeps the newest `keep` items for a tool and deletes the rest. */
export async function trimRecent(tool: ToolId, keep: number): Promise<void> {
	const items = await listRecent(tool);
	await Promise.all(items.slice(keep).map((item) => deleteRecent(item.id)));
}

export async function putBlob(id: string, blob: Blob): Promise<void> {
	const db = await getDB();
	await db.put("blobs", blob, id);
}

export async function getBlob(id: string): Promise<Blob | undefined> {
	const db = await getDB();
	return db.get("blobs", id);
}

// ── Handoff between tools ────────────────────────────────────────────────
// An in-memory map covers client-side navigation; IndexedDB covers a reload
// or a link opened in the same tab.

const memoryHandoff = new Map<string, File[]>();

export type HandoffTarget = "convert" | "palette" | "font";

export async function setHandoff(target: HandoffTarget, files: File[]): Promise<void> {
	memoryHandoff.set(target, files);
	try {
		const db = await getDB();
		await db.put("handoff", { key: target, files, createdAt: Date.now() });
	} catch {
		// Memory handoff still works for client-side navigation.
	}
}

/** Returns and clears files waiting for a tool. Stale (>1 h) handoffs are dropped. */
export async function takeHandoff(target: HandoffTarget): Promise<File[]> {
	const inMemory = memoryHandoff.get(target);
	memoryHandoff.delete(target);
	try {
		const db = await getDB();
		const record = await db.get("handoff", target);
		await db.delete("handoff", target);
		if (inMemory) return inMemory;
		if (record && Date.now() - record.createdAt < 60 * 60 * 1000) {
			return record.files;
		}
	} catch {
		// Fall through to the in-memory copy.
	}
	return inMemory ?? [];
}

/** Low-level sfnt (TTF/OTF) table I/O and WOFF 1.0 wrapping. */

export type SfntTable = { tag: string; data: Uint8Array };

export function readSfnt(bytes: Uint8Array): { flavor: number; tables: SfntTable[] } {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const flavor = view.getUint32(0);
	const numTables = view.getUint16(4);
	const tables: SfntTable[] = [];
	for (let i = 0; i < numTables; i++) {
		const rec = 12 + i * 16;
		const tag = String.fromCharCode(...bytes.slice(rec, rec + 4));
		const offset = view.getUint32(rec + 8);
		const length = view.getUint32(rec + 12);
		tables.push({ tag, data: bytes.slice(offset, offset + length) });
	}
	return { flavor, tables };
}

function checksum(data: Uint8Array): number {
	const padded = data.length % 4 === 0 ? data : pad4(data);
	const view = new DataView(padded.buffer, padded.byteOffset, padded.byteLength);
	let sum = 0;
	for (let i = 0; i < padded.length; i += 4) sum = (sum + view.getUint32(i)) >>> 0;
	return sum;
}

function pad4(data: Uint8Array): Uint8Array {
	const len = (data.length + 3) & ~3;
	if (len === data.length) return data;
	const out = new Uint8Array(len);
	out.set(data);
	return out;
}

/** Builds a font file from tables, with correct checksums and head adjustment. */
export function assembleSfnt(flavor: number, input: SfntTable[]): Uint8Array {
	const tables = [...input].sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0));
	const n = tables.length;
	const log2 = Math.floor(Math.log2(n));
	const searchRange = 2 ** log2 * 16;
	const headerSize = 12 + n * 16;
	let size = headerSize;
	for (const t of tables) size += (t.data.length + 3) & ~3;
	const out = new Uint8Array(size);
	const view = new DataView(out.buffer);
	view.setUint32(0, flavor);
	view.setUint16(4, n);
	view.setUint16(6, searchRange);
	view.setUint16(8, log2);
	view.setUint16(10, n * 16 - searchRange);
	let offset = headerSize;
	let headOffset = -1;
	tables.forEach((table, i) => {
		const data = table.tag === "head" ? zeroAdjustment(table.data) : table.data;
		const rec = 12 + i * 16;
		for (let k = 0; k < 4; k++) out[rec + k] = table.tag.charCodeAt(k);
		view.setUint32(rec + 4, checksum(data));
		view.setUint32(rec + 8, offset);
		view.setUint32(rec + 12, data.length);
		out.set(data, offset);
		if (table.tag === "head") headOffset = offset;
		offset += (data.length + 3) & ~3;
	});
	if (headOffset >= 0) {
		view.setUint32(headOffset + 8, (0xb1b0afba - checksum(out)) >>> 0);
	}
	return out;
}

function zeroAdjustment(head: Uint8Array): Uint8Array {
	const copy = head.slice();
	new DataView(copy.buffer).setUint32(8, 0);
	return copy;
}

/** Wraps an sfnt in WOFF 1.0, zlib-compressing each table. */
export async function sfntToWoff(sfnt: Uint8Array): Promise<Uint8Array> {
	const { zlibSync } = await import("fflate");
	const { flavor, tables } = readSfnt(sfnt);
	const sorted = [...tables].sort((a, b) => (a.tag < b.tag ? -1 : 1));
	const entries = sorted.map((t) => {
		const compressed = zlibSync(t.data, { level: 9 });
		const data = compressed.length < t.data.length ? compressed : t.data;
		return { tag: t.tag, data, origLength: t.data.length, origChecksum: checksum(t.data) };
	});
	const headerSize = 44 + entries.length * 20;
	let size = headerSize;
	for (const e of entries) size += (e.data.length + 3) & ~3;
	const totalSfntSize = 12 + 16 * entries.length + entries.reduce((s, e) => s + ((e.origLength + 3) & ~3), 0);
	const out = new Uint8Array(size);
	const view = new DataView(out.buffer);
	out.set([0x77, 0x4f, 0x46, 0x46]); // wOFF
	view.setUint32(4, flavor);
	view.setUint32(8, size);
	view.setUint16(12, entries.length);
	view.setUint32(16, totalSfntSize);
	view.setUint16(20, 1);
	let offset = headerSize;
	entries.forEach((e, i) => {
		const rec = 44 + i * 20;
		for (let k = 0; k < 4; k++) out[rec + k] = e.tag.charCodeAt(k);
		view.setUint32(rec + 4, offset);
		view.setUint32(rec + 8, e.data.length);
		view.setUint32(rec + 12, e.origLength);
		view.setUint32(rec + 16, e.origChecksum);
		out.set(e.data, offset);
		offset += (e.data.length + 3) & ~3;
	});
	return out;
}

/** A writer for big-endian binary tables. */
export class BinaryWriter {
	private bytes: number[] = [];
	u8(v: number) {
		this.bytes.push(v & 255);
		return this;
	}
	u16(v: number) {
		this.bytes.push((v >> 8) & 255, v & 255);
		return this;
	}
	i16(v: number) {
		return this.u16(v < 0 ? v + 0x10000 : v);
	}
	u32(v: number) {
		this.bytes.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
		return this;
	}
	get length() {
		return this.bytes.length;
	}
	pad4() {
		while (this.bytes.length % 4) this.bytes.push(0);
		return this;
	}
	toBytes() {
		return new Uint8Array(this.bytes);
	}
}

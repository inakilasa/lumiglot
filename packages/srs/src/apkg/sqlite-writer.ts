// Minimal SQLite 3 file writer: rowid tables only, one b-tree per table, no indexes.
// Enough for Anki's collection; read back with a real SQLite in the tests.
export type SqlValue = number | string | null;
export interface TableSpec {
  name: string;
  sql: string;
  rows: readonly { rowid: number; values: readonly SqlValue[] }[];
}

const PAGE_SIZE = 4096;
const MAX_LOCAL = PAGE_SIZE - 35;
const MIN_LOCAL = Math.floor(((PAGE_SIZE - 12) * 32) / 255) - 23;
const encoder = new TextEncoder();

function varint(value: number): number[] {
  if (value < 0x80) return [value];
  const out: number[] = [];
  let rest = value;
  while (rest >= 0x80) {
    out.unshift((rest % 0x80) | (out.length > 0 ? 0x80 : 0));
    rest = Math.floor(rest / 0x80);
  }
  out.unshift(rest | 0x80);
  return out;
}

/** One record (a row's payload): header of serial types, then the values. */
export function encodeRecord(values: readonly SqlValue[]): Uint8Array {
  const types: number[] = [];
  const chunks: Uint8Array[] = [];
  for (const value of values) {
    if (value === null) types.push(0);
    else if (typeof value === "string") {
      const bytes = encoder.encode(value);
      types.push(13 + 2 * bytes.length);
      chunks.push(bytes);
    } else {
      if (!Number.isSafeInteger(value)) throw new Error("Only integers are supported");
      if (value === 0 || value === 1) types.push(8 + value);
      else {
        const wide = value > 2 ** 31 - 1 || value < -(2 ** 31);
        const bytes = new Uint8Array(wide ? 8 : 4);
        const view = new DataView(bytes.buffer);
        if (wide) view.setBigInt64(0, BigInt(value));
        else view.setInt32(0, value);
        types.push(wide ? 6 : 4);
        chunks.push(bytes);
      }
    }
  }
  const typeBytes = types.flatMap(varint);
  const headerSize = typeBytes.length + 1;
  const header = [...varint(headerSize), ...typeBytes];
  const total = header.length + chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  out.set(header);
  let offset = header.length;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

interface Cell {
  bytes: Uint8Array;
  rowid: number;
}

class PageStore {
  readonly pages: Uint8Array[] = [new Uint8Array(PAGE_SIZE)];

  allocate(): { number: number; bytes: Uint8Array } {
    const bytes = new Uint8Array(PAGE_SIZE);
    this.pages.push(bytes);
    return { number: this.pages.length, bytes };
  }

  /** The cell of a leaf row; a payload that is too large spills into overflow pages. */
  leafCell(rowid: number, payload: Uint8Array): Cell {
    let local = payload.length;
    let firstOverflow = 0;
    if (payload.length > MAX_LOCAL) {
      const usable = PAGE_SIZE - 4;
      const spill = MIN_LOCAL + ((payload.length - MIN_LOCAL) % usable);
      local = spill <= MAX_LOCAL ? spill : MIN_LOCAL;
      firstOverflow = this.writeOverflow(payload.subarray(local));
    }
    const head = [...varint(payload.length), ...varint(rowid)];
    const bytes = new Uint8Array(head.length + local + (firstOverflow ? 4 : 0));
    bytes.set(head);
    bytes.set(payload.subarray(0, local), head.length);
    if (firstOverflow) new DataView(bytes.buffer).setUint32(head.length + local, firstOverflow);
    return { bytes, rowid };
  }

  private writeOverflow(rest: Uint8Array): number {
    const usable = PAGE_SIZE - 4;
    let first = 0;
    let previous: Uint8Array | undefined;
    for (let offset = 0; offset < rest.length; offset += usable) {
      const page = this.allocate();
      page.bytes.set(rest.subarray(offset, offset + usable), 4);
      if (previous) new DataView(previous.buffer).setUint32(0, page.number);
      else first = page.number;
      previous = page.bytes;
    }
    return first;
  }

  /** Packs cells into leaf pages (greedy); returns [pageNumber, maxRowid] per page. */
  leafPages(cells: readonly Cell[]): { number: number; maxRowid: number }[] {
    const groups: Cell[][] = [[]];
    let used = 8;
    for (const cell of cells) {
      const need = cell.bytes.length + 2;
      if (used + need > PAGE_SIZE && groups[groups.length - 1]?.length) {
        groups.push([]);
        used = 8;
      }
      groups[groups.length - 1]?.push(cell);
      used += need;
    }
    return groups.map((group) => this.writeLeaf(group));
  }

  private writeLeaf(cells: readonly Cell[]): { number: number; maxRowid: number } {
    const page = this.allocate();
    return { number: page.number, maxRowid: writeLeafInto(page.bytes, 0, cells) };
  }

  /** Builds interior levels above `children` until one root remains; returns its page number. */
  rootOver(children: { number: number; maxRowid: number }[]): number {
    let level = children;
    while (level.length > 1) {
      const next: { number: number; maxRowid: number }[] = [];
      // Even groups: a trailing group of one child would make a cell-less interior page.
      const size = Math.ceil(level.length / Math.ceil(level.length / 200));
      for (let start = 0; start < level.length; start += size) {
        const group = level.slice(start, start + size);
        const page = this.allocate();
        writeInterior(page.bytes, group);
        next.push({ number: page.number, maxRowid: group[group.length - 1]?.maxRowid ?? 0 });
      }
      level = next;
    }
    return level[0]?.number ?? 0;
  }
}

/** Writes a leaf b-tree page body at `base` (100 on page 1); returns the max rowid. */
function writeLeafInto(bytes: Uint8Array, base: number, cells: readonly Cell[]): number {
  const view = new DataView(bytes.buffer);
  let end = PAGE_SIZE;
  const pointers: number[] = [];
  for (const cell of cells) {
    end -= cell.bytes.length;
    bytes.set(cell.bytes, end);
    pointers.push(end);
  }
  if (base + 8 + pointers.length * 2 > end) throw new Error("Page overflow");
  bytes[base] = 0x0d;
  view.setUint16(base + 3, cells.length);
  view.setUint16(base + 5, end);
  pointers.forEach((pointer, index) => {
    view.setUint16(base + 8 + index * 2, pointer);
  });
  return cells[cells.length - 1]?.rowid ?? 0;
}

function writeInterior(
  bytes: Uint8Array,
  children: readonly { number: number; maxRowid: number }[],
) {
  const view = new DataView(bytes.buffer);
  const last = children[children.length - 1];
  if (!last) throw new Error("Interior page without children");
  let end = PAGE_SIZE;
  const pointers: number[] = [];
  for (const child of children.slice(0, -1)) {
    const key = varint(child.maxRowid);
    end -= 4 + key.length;
    view.setUint32(end, child.number);
    bytes.set(key, end + 4);
    pointers.push(end);
  }
  bytes[0] = 0x05;
  view.setUint16(3, pointers.length);
  view.setUint16(5, end);
  view.setUint32(8, last.number);
  pointers.forEach((pointer, index) => {
    view.setUint16(12 + index * 2, pointer);
  });
}

function writeHeader(bytes: Uint8Array, pageCount: number): void {
  const view = new DataView(bytes.buffer);
  bytes.set(encoder.encode("SQLite format 3\0"));
  view.setUint16(16, PAGE_SIZE);
  bytes[18] = 1;
  bytes[19] = 1;
  bytes[21] = 64;
  bytes[22] = 32;
  bytes[23] = 32;
  view.setUint32(24, 1); // file change counter
  view.setUint32(28, pageCount);
  view.setUint32(40, 1); // schema cookie
  view.setUint32(44, 4); // schema format
  view.setUint32(56, 1); // UTF-8
  view.setUint32(92, 1);
}

/** The bytes of a SQLite database holding `tables` (each row `rowid` + `values`). */
export function writeSqlite(tables: readonly TableSpec[]): Uint8Array {
  const store = new PageStore();
  const master: Cell[] = [];
  tables.forEach((table, index) => {
    const cells = table.rows.map((row) => store.leafCell(row.rowid, encodeRecord(row.values)));
    const leaves = store.leafPages(cells);
    const root = store.rootOver(leaves);
    const record = encodeRecord(["table", table.name, table.name, root, table.sql]);
    master.push(store.leafCell(index + 1, record));
  });
  const first = store.pages[0];
  if (!first) throw new Error("No first page");
  writeLeafInto(first, 100, master);
  writeHeader(first, store.pages.length);
  const out = new Uint8Array(store.pages.length * PAGE_SIZE);
  store.pages.forEach((page, index) => {
    out.set(page, index * PAGE_SIZE);
  });
  return out;
}

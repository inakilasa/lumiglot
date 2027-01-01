// The few protobuf wire-format pieces the build scripts need (no dependency): read a message's
// fields as byte ranges, and write fields back. Lengths and tags are checked against the buffer.

export interface Field {
  readonly number: number;
  /** The payload of a length-delimited or fixed field, or the number of a varint. */
  readonly value: Uint8Array | number;
  /** The whole field as stored (tag included), to copy it unchanged. */
  readonly raw: Uint8Array;
}

/** Reads a varint at `at`: [value, next offset]. Values above 2^53 are not needed here. */
function varint(bytes: Uint8Array, from: number): [number, number] {
  let at = from;
  let value = 0;
  for (let shift = 0; shift < 70; shift += 7) {
    if (at >= bytes.length) throw new Error("protobuf: truncated varint");
    const byte = bytes[at++] ?? 0;
    value += (byte & 0x7f) * 2 ** shift;
    if (byte < 0x80) return [value, at];
  }
  throw new Error("protobuf: varint too long");
}

const FIXED_BYTES: Readonly<Record<number, number>> = { 1: 8, 5: 4 };

/** The fields of a message, in order. */
export function fieldsOf(bytes: Uint8Array): Field[] {
  const fields: Field[] = [];
  let at = 0;
  while (at < bytes.length) {
    const start = at;
    const [tag, afterTag] = varint(bytes, at);
    const wire = tag % 8;
    let value: Uint8Array | number;
    if (wire === 0) [value, at] = varint(bytes, afterTag);
    else {
      const [length, from] =
        wire === 2 ? varint(bytes, afterTag) : [FIXED_BYTES[wire] ?? Number.NaN, afterTag];
      if (Number.isNaN(length)) throw new Error(`protobuf: unexpected wire type ${wire}`);
      at = from + length;
      if (at > bytes.length) throw new Error("protobuf: truncated field");
      value = bytes.subarray(from, at);
    }
    fields.push({ number: Math.floor(tag / 8), value, raw: bytes.subarray(start, at) });
  }
  return fields;
}

/** A field that must be length-delimited (a message, a string or bytes). */
export function payload(field: Field | undefined): Uint8Array {
  if (!(field?.value instanceof Uint8Array)) throw new Error("protobuf: unexpected field");
  return field.value;
}

export const textOf = (field: Field | undefined): string =>
  Buffer.from(payload(field)).toString("utf8");

function encodeVarint(value: number): Buffer {
  const out: number[] = [];
  let rest = value;
  while (rest >= 0x80) {
    out.push((rest % 0x80) | 0x80);
    rest = Math.floor(rest / 0x80);
  }
  out.push(rest);
  return Buffer.from(out);
}

export const numberField = (number: number, value: number): Buffer =>
  Buffer.concat([encodeVarint(number * 8), encodeVarint(value)]);

export function bytesField(number: number, content: string | Uint8Array): Buffer {
  const data = typeof content === "string" ? Buffer.from(content, "utf8") : content;
  return Buffer.concat([encodeVarint(number * 8 + 2), encodeVarint(data.length), data]);
}

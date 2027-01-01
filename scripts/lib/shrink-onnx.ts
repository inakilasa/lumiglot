// Makes a convolutional speech model ~4x smaller to download and to keep in memory (ADR-0022):
// every convolution weight is stored as 8-bit integers with one scale per output channel, and a
// standard ONNX DequantizeLinear node turns it back into floats when the model loads. Nothing else
// in the graph changes. Plain arithmetic on the file's bytes: the same input always gives the same
// output, so the result's SHA-256 is pinned like any other file.

import { bytesField, fieldsOf, numberField, payload, textOf } from "./protobuf.ts";

// Field numbers of onnx.proto (ModelProto, GraphProto, TensorProto, NodeProto, AttributeProto).
const MODEL_GRAPH = 7;
const GRAPH_NODE = 1;
const GRAPH_INITIALIZER = 5;
const TENSOR = { dims: 1, type: 2, name: 8, raw: 9 };
const NODE = { input: 1, output: 2, name: 3, op: 4, attribute: 5 };
const ATTRIBUTE = { name: 1, int: 3, type: 20 };
const FLOAT = 1;
const INT8 = 3;
const ATTRIBUTE_INT = 2;
/** Smaller tensors (biases, normalisation) stay as they are: nothing to gain. */
const MIN_VALUES = 2_000;
const MAX_INT8 = 127;

interface Tensor {
  readonly name: string;
  readonly type: number;
  readonly dims: readonly number[];
  readonly raw: Uint8Array | undefined;
}

function readTensor(bytes: Uint8Array): Tensor {
  const fields = fieldsOf(bytes);
  const field = (number: number) => fields.find((candidate) => candidate.number === number);
  const dims = fields.filter((f) => f.number === TENSOR.dims).map((f) => f.value);
  if (!dims.every((dim) => typeof dim === "number")) throw new Error("packed dims not supported");
  const raw = field(TENSOR.raw);
  return {
    name: textOf(field(TENSOR.name)),
    type: Number(field(TENSOR.type)?.value),
    dims,
    raw: raw && payload(raw),
  };
}

const tensor = (name: string, type: number, dims: readonly number[], raw: Uint8Array): Buffer =>
  Buffer.concat([
    ...dims.map((dim) => numberField(TENSOR.dims, dim)),
    numberField(TENSOR.type, type),
    bytesField(TENSOR.name, name),
    bytesField(TENSOR.raw, raw),
  ]);

/** Int8 values and one scale per slice of the first dimension (the output channels). */
export function quantize(values: Float32Array, channels: number) {
  const size = values.length / channels;
  const scales = new Float32Array(channels);
  const out = new Int8Array(values.length);
  for (let c = 0; c < channels; c++) {
    let peak = 1e-8;
    for (let i = c * size; i < (c + 1) * size; i++) peak = Math.max(peak, Math.abs(values[i] ?? 0));
    scales[c] = peak / MAX_INT8;
    const scale = scales[c] ?? 1; // as stored: rounded to 32 bits
    for (let i = c * size; i < (c + 1) * size; i++) {
      out[i] = Math.max(-MAX_INT8, Math.min(MAX_INT8, Math.round((values[i] ?? 0) / scale)));
    }
  }
  return { out, scales };
}

const bytesOf = (array: Int8Array | Float32Array) =>
  Buffer.from(array.buffer, array.byteOffset, array.byteLength);

function dequantizeNode(name: string): Buffer {
  const axis = Buffer.concat([
    bytesField(ATTRIBUTE.name, "axis"),
    numberField(ATTRIBUTE.int, 0),
    numberField(ATTRIBUTE.type, ATTRIBUTE_INT),
  ]);
  return Buffer.concat([
    ...["q", "scale", "zero"].map((part) => bytesField(NODE.input, `${name}_${part}`)),
    bytesField(NODE.output, name),
    bytesField(NODE.name, `${name}_dequantize`),
    bytesField(NODE.op, "DequantizeLinear"),
    bytesField(NODE.attribute, axis),
  ]);
}

function shrinkWeight({ name, dims, raw }: Tensor) {
  const values = new Float32Array(Uint8Array.from(raw ?? []).buffer);
  const channels = dims[0] ?? 1;
  if (values.length !== dims.reduce((a, b) => a * b, 1)) throw new Error(`${name}: bad size`);
  const { out, scales } = quantize(values, channels);
  return {
    node: dequantizeNode(name),
    tensors: [
      tensor(`${name}_q`, INT8, dims, bytesOf(out)),
      tensor(`${name}_scale`, FLOAT, [channels], bytesOf(scales)),
      tensor(`${name}_zero`, INT8, [channels], Buffer.alloc(channels)),
    ],
  };
}

const isConvWeight = (t: Tensor): boolean =>
  t.type === FLOAT && t.dims.length === 3 && (t.raw?.length ?? 0) / 4 > MIN_VALUES;

function shrinkGraph(graph: Uint8Array): Buffer {
  const nodes: Uint8Array[] = [];
  const rest: Uint8Array[] = [];
  for (const field of fieldsOf(graph)) {
    const parsed = field.number === GRAPH_INITIALIZER ? readTensor(payload(field)) : undefined;
    if (!parsed || !isConvWeight(parsed)) {
      rest.push(field.raw);
      continue;
    }
    const { node, tensors } = shrinkWeight(parsed);
    nodes.push(bytesField(GRAPH_NODE, node)); // before every node that reads the weight
    rest.push(...tensors.map((t) => bytesField(GRAPH_INITIALIZER, t)));
  }
  if (nodes.length === 0) throw new Error("no convolution weights found");
  return Buffer.concat([...nodes, ...rest]);
}

/** The ONNX model `bytes` with its convolution weights stored as int8. */
export function shrinkOnnx(bytes: Uint8Array): Buffer {
  return Buffer.concat(
    fieldsOf(bytes).map((field) =>
      field.number === MODEL_GRAPH
        ? bytesField(MODEL_GRAPH, shrinkGraph(payload(field)))
        : Buffer.from(field.raw),
    ),
  );
}

/** The pieces of a SentencePiece model, one per line in id order (the CTC blank comes after). */
export function sentencePieces(bytes: Uint8Array): Buffer {
  const pieces = fieldsOf(bytes)
    .filter((field) => field.number === 1)
    .map((piece) => textOf(fieldsOf(payload(piece)).find((field) => field.number === 1)));
  if (pieces.length === 0 || pieces.some((piece) => piece === "" || /[\r\n]/.test(piece))) {
    throw new Error("unexpected SentencePiece model");
  }
  return Buffer.from(`${pieces.join("\n")}\n`, "utf8");
}

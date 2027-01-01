import { describe, expect, it } from "vitest";
import {
  bytesField,
  type Field,
  fieldsOf,
  numberField,
  payload,
  textOf,
} from "../scripts/lib/protobuf.ts";
import { quantize, sentencePieces, shrinkOnnx } from "../scripts/lib/shrink-onnx.ts";

const floats = (values: number[]) => Buffer.from(Float32Array.from(values).buffer);
const tensor = (name: string, dims: number[], values: number[]) =>
  Buffer.concat([
    ...dims.map((d) => numberField(1, d)),
    numberField(2, 1),
    bytesField(8, name),
    bytesField(9, floats(values)),
  ]);
const weight = Array.from({ length: 2 * 1_500 }, (_, i) => Math.sin(i) * (i < 1_500 ? 1 : 100));
const conv = bytesField(4, "Conv");
const graph = Buffer.concat([
  bytesField(1, conv),
  bytesField(5, tensor("w", [2, 1_500, 1], weight)),
  bytesField(5, tensor("bias", [2], [1, 2])),
]);
const model = Buffer.concat([numberField(1, 8), bytesField(7, graph)]);

const graphOf = (bytes: Uint8Array) =>
  fieldsOf(payload(fieldsOf(bytes).find((f) => f.number === 7)));
const nameOf = (field: Field | undefined, number: number) =>
  textOf(fieldsOf(payload(field)).find((f) => f.number === number));

describe("shrinkOnnx", () => {
  it("stores the convolution weight as int8 and restores it under its name before the nodes", () => {
    const small = shrinkOnnx(model);
    expect(small.length).toBeLessThan(model.length / 3);
    const fields = graphOf(small);
    const nodes = fields.filter((f) => f.number === 1);
    expect(nodes.map((n) => nameOf(n, 4))).toEqual(["DequantizeLinear", "Conv"]);
    expect(nameOf(nodes[0], 2)).toBe("w");
    const tensors = fields.filter((f) => f.number === 5).map((t) => nameOf(t, 8));
    expect(tensors).toEqual(["w_q", "w_scale", "w_zero", "bias"]);
  });

  it("gives the same bytes every time", () => {
    expect(shrinkOnnx(model).equals(shrinkOnnx(model))).toBe(true);
  });

  it("keeps every value within half a step of its channel's scale", () => {
    const { out, scales } = quantize(Float32Array.from(weight), 2);
    weight.forEach((value, i) => {
      const scale = scales[i < 1_500 ? 0 : 1] ?? 0;
      expect(Math.abs((out[i] ?? 0) * scale - value)).toBeLessThanOrEqual(scale * 0.501);
    });
  });

  it("refuses a file that is cut or holds no convolution", () => {
    expect(() => shrinkOnnx(model.subarray(0, model.length - 10))).toThrow("truncated");
    expect(() => shrinkOnnx(bytesField(7, bytesField(1, conv)))).toThrow("no convolution");
  });
});

describe("sentencePieces", () => {
  const piece = (text: string) => bytesField(1, bytesField(1, text));
  it("lists the pieces in order", () => {
    const file = Buffer.concat([piece("<unk>"), piece("▁è"), numberField(9, 1)]);
    expect(sentencePieces(file).toString()).toBe("<unk>\n▁è\n");
  });
  it("refuses an unexpected file", () => {
    expect(() => sentencePieces(numberField(9, 1))).toThrow("SentencePiece");
  });
});

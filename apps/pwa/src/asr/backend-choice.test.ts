import { describe, expect, it } from "vitest";
import { decideBackend, describeChoice, localChoiceStore } from "./backend-choice";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  };
}

describe("decideBackend", () => {
  it("takes WebGPU only when it is correct and clearly faster", () => {
    expect(decideBackend({ wasmMs: 2_000, webgpuMs: 400, webgpuCorrect: true })).toMatchObject({
      backend: "webgpu",
      why: "webgpu-faster",
    });
    expect(decideBackend({ wasmMs: 2_000, webgpuMs: 1_900, webgpuCorrect: true })).toMatchObject({
      backend: "wasm",
      why: "webgpu-slower",
    });
    expect(decideBackend({ wasmMs: 2_000, webgpuMs: 100, webgpuCorrect: false })).toMatchObject({
      backend: "wasm",
      why: "webgpu-wrong",
    });
    expect(
      decideBackend({ wasmMs: 2_000, webgpuMs: undefined, webgpuCorrect: false }),
    ).toMatchObject({ backend: "wasm", why: "webgpu-failed" });
  });
});

describe("localChoiceStore", () => {
  it("remembers a measurement for the same browser version only", () => {
    const storage = memoryStorage();
    const choice = {
      backend: "webgpu",
      why: "webgpu-faster",
      wasmMs: 2_000,
      webgpuMs: 400,
    } as const;
    localChoiceStore(storage, "Browser/1").save(choice);
    expect(localChoiceStore(storage, "Browser/1").load()).toEqual(choice);
    expect(localChoiceStore(storage, "Browser/2").load()).toBeUndefined();
  });

  it("ignores anything it did not write (validated on read)", () => {
    const storage = memoryStorage();
    for (const junk of ["{", "null", '{"v":1,"browser":"B","backend":"cuda","why":"x"}']) {
      storage.map.set("lumiglot.asr-backend", junk);
      expect(localChoiceStore(storage, "B").load()).toBeUndefined();
    }
  });
});

describe("describeChoice", () => {
  it("states the backend, why and the measured times", () => {
    expect(describeChoice({ backend: "wasm", why: "no-webgpu" })).toBe("wasm (no-webgpu)");
    expect(
      describeChoice({ backend: "webgpu", why: "webgpu-faster", wasmMs: 1999.6, webgpuMs: 410.2 }),
    ).toBe("webgpu (webgpu-faster: webgpu 410 vs wasm 2000 ms)");
  });
});

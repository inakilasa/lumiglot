import { describe, expect, it } from "vitest";
import { lockDownWorker } from "./worker-lockdown";

describe("lockDownWorker", () => {
  it("disables network, nested workers and blob: URLs, for good", async () => {
    class FakeUrl {}
    class FakeCache {
      add() {
        return "fetched";
      }
      match() {
        return "read";
      }
    }
    const scope: Record<string, unknown> = {
      Cache: FakeCache,
      fetch: () => Promise.resolve("network"),
      XMLHttpRequest: class {},
      WebSocket: class {},
      URL: Object.assign(FakeUrl, { createObjectURL: () => "blob:x" }),
    };
    lockDownWorker(scope);
    await expect((scope.fetch as () => Promise<unknown>)()).rejects.toThrow("disabled");
    for (const name of [
      "XMLHttpRequest",
      "WebSocket",
      "WebSocketStream",
      "WebTransport",
      "EventSource",
      "Worker",
      "SharedWorker",
    ]) {
      expect(() => (scope[name] as () => unknown)()).toThrow("disabled");
    }
    expect(() => (FakeUrl as unknown as { createObjectURL(): string }).createObjectURL()).toThrow();
    expect(() => new FakeCache().add()).toThrow("disabled");
    expect(new FakeCache().match()).toBe("read");
    expect(() => {
      scope.fetch = () => Promise.resolve("again");
    }).toThrow();
  });
});

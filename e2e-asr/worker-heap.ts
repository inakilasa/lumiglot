import type { Browser } from "@playwright/test";

interface HeapUsage {
  usedSize: number;
  totalSize: number;
  backingStorageSize?: number;
}

/**
 * Peak JS heap and ArrayBuffer backing stores (WebAssembly memory included) of the speech worker,
 * polled over CDP (Chromium only). Splits the renderer's RSS into JS, buffers and the rest.
 */
export async function watchWorkerHeap(browser: Browser) {
  const cdp = await browser.newBrowserCDPSession();
  let target: string | undefined;
  let nextId = 1;
  const waiting = new Map<number, (value: HeapUsage) => void>();
  cdp.on("Target.receivedMessageFromTarget", (event) => {
    const reply = JSON.parse(event.message) as { id?: number; result?: HeapUsage };
    if (reply.id !== undefined && reply.result) waiting.get(reply.id)?.(reply.result);
  });
  const peak = { usedMb: 0, buffersMb: 0 };
  const poll = async () => {
    if (!target) {
      const { targetInfos } = await cdp.send("Target.getTargets");
      const worker = targetInfos.find((t) => t.type === "worker");
      if (!worker) return;
      target = (await cdp.send("Target.attachToTarget", { targetId: worker.targetId })).sessionId;
    }
    const id = nextId++;
    const usage = new Promise<HeapUsage>((resolve) => waiting.set(id, resolve));
    const message = JSON.stringify({ id, method: "Runtime.getHeapUsage" });
    await cdp.send("Target.sendMessageToTarget", { sessionId: target, message });
    const result = await Promise.race([usage, new Promise<undefined>((r) => setTimeout(r, 1_000))]);
    waiting.delete(id);
    if (!result) {
      target = undefined; // the worker ended: find the next one
      return;
    }
    peak.usedMb = Math.max(peak.usedMb, Math.round(result.usedSize / 2 ** 20));
    peak.buffersMb = Math.max(
      peak.buffersMb,
      Math.round((result.backingStorageSize ?? 0) / 2 ** 20),
    );
  };
  let running = true;
  const loop = (async () => {
    while (running) {
      await poll().catch(() => {
        target = undefined;
      });
      await new Promise((r) => setTimeout(r, 100));
    }
  })();
  return {
    /** Peaks since the last call. */
    take() {
      const taken = { ...peak };
      peak.usedMb = 0;
      peak.buffersMb = 0;
      return taken;
    },
    async stop() {
      running = false;
      await loop;
      await cdp.detach();
    },
  };
}

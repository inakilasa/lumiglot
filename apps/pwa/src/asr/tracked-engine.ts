import type { AsrRuntimeDeps } from "./asr-runtime-types";
import type { AsrBackend } from "./whisper";
import { WorkerEngine } from "./worker-engine";

/**
 * A new worker on `backend`, added to `live` until it ends, so that a release ends it whatever it
 * is doing. The crash guard is armed before the worker exists and disarmed once none is left;
 * stages are marked except while probing (a probe crash only forgets WebGPU).
 */
export function spawnTracked(
  deps: Pick<AsrRuntimeDeps, "spawn" | "guard">,
  backend: AsrBackend,
  live: Set<WorkerEngine>,
  probing: () => boolean,
  onCrash: (engine: WorkerEngine) => void,
): WorkerEngine {
  deps.guard?.arm(probing() ? "probe" : "load");
  const engine = new WorkerEngine(deps.spawn, backend, () => onCrash(engine));
  live.add(engine);
  engine.onStage((stage) => !probing() && deps.guard?.arm(stage));
  engine.onEnd(() => {
    live.delete(engine);
    if (live.size === 0) deps.guard?.disarm(); // no model in memory any more
  });
  return engine;
}

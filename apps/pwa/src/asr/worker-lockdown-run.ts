import { lockDownWorker } from "./worker-lockdown";

// Imported first by the speech worker: ES imports run in order, so this runs before any other
// module of the worker (zod, the stores, later transformers.js and onnxruntime) is evaluated.
lockDownWorker();

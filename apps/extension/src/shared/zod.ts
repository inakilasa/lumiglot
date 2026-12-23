// zod with its code-generating fast path off. The extension's pages and scripts never evaluate
// strings as code (strict CSP, no `eval`); zod's fast path would try `new Function`. Import `z` from here.
import { z } from "zod";

z.config({ jitless: true });

export { z };

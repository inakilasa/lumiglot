// Tiny static server for the test page (end-to-end tests and trying the extension by hand).
// Usage: node serve.mjs [port]. Listens on 127.0.0.1 only.
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const port = Number(process.argv[2] ?? 4180);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".webm": "video/webm",
  ".vtt": "text/vtt; charset=utf-8",
  ".css": "text/css",
  ".wav": "audio/wav",
  ".srt": "application/x-subrip",
};

createServer((request, response) => {
  const path = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
  // The YouTube-shaped page answers the paths a YouTube page has (/watch, /feed, /shorts/...).
  const youtubeShaped = path === "/watch" || path === "/feed" || path.startsWith("/shorts/");
  const file = normalize(
    join(root, path === "/" ? "index.html" : youtubeShaped ? "youtube.html" : path),
  );
  if (!file.startsWith(root) || file.endsWith("serve.mjs") || !existsSync(file)) {
    response.writeHead(404).end("not found");
    return;
  }
  const type = types[extname(file)] ?? "application/octet-stream";
  const size = statSync(file).size;
  // Video seeking needs byte ranges.
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? "");
  if (range) {
    const start = range[1] === "" ? 0 : Number(range[1]);
    const end = range[2] === "" ? size - 1 : Math.min(Number(range[2]), size - 1);
    response.writeHead(206, {
      "content-type": type,
      "content-range": `bytes ${start}-${end}/${size}`,
      "content-length": end - start + 1,
      "accept-ranges": "bytes",
    });
    createReadStream(file, { start, end }).pipe(response);
    return;
  }
  response.writeHead(200, {
    "content-type": type,
    "content-length": size,
    "accept-ranges": "bytes",
  });
  createReadStream(file).pipe(response);
}).listen(port, "127.0.0.1");

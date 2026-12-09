// Tiny static server for Railway. Serves the built app under /spelljar with a
// single-page-app fallback, so deep links such as /spelljar/progress work when
// StoryJar rewrites storyjar.co.uk/spelljar/* to this service.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = "/spelljar";
const DIST = resolve(fileURLToPath(new URL("./dist", import.meta.url)));
const PORT = Number(process.env.PORT) || 4173;
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon",
  ".woff2": "font/woff2", ".woff": "font/woff", ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
};

async function fileAt(path) {
  try { const s = await stat(path); return s.isFile() ? path : null; } catch { return null; }
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  let path = decodeURIComponent(url.pathname);
  if (path === "/health") { res.writeHead(200, { "content-type": "text/plain" }); return res.end("ok"); }
  if (path === "/" || path === BASE) { res.writeHead(302, { location: BASE + "/" }); return res.end(); }
  if (!path.startsWith(BASE + "/")) { res.writeHead(404, { "content-type": "text/plain" }); return res.end("Not found"); }
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); return res.end(); }

  const rel = normalize(path.slice(BASE.length)).replace(/^([/\\]|\.\.)+/, "");
  const wanted = join(DIST, rel);
  let file = wanted.startsWith(DIST) ? await fileAt(wanted) : null;
  const isAsset = rel.startsWith("assets/");
  if (!file) {
    if (isAsset || extname(rel)) { res.writeHead(404, { "content-type": "text/plain" }); return res.end("Not found"); }
    file = join(DIST, "index.html"); // SPA fallback
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, {
      "content-type": TYPES[extname(file)] ?? "application/octet-stream",
      "cache-control": isAsset ? "public, max-age=31536000, immutable" : "no-cache",
      "x-content-type-options": "nosniff",
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch {
    res.writeHead(500, { "content-type": "text/plain" }); res.end("Server error");
  }
}).listen(PORT, () => console.log(`Spelljar on http://localhost:${PORT}${BASE}/`));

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

// SECURITY HEADERS ARE SET HERE, NOT BY STORYJAR. A response that StoryJar
// proxies from this service does not pick up the headers StoryJar puts on its
// own pages (checked 9 December 2026: /spelljar came back with none of them).
// These pages run on StoryJar's origin with the teacher's session, so they
// carry the same protections, and a tighter script rule: the build has no
// inline script, so none is allowed. Inline styles are allowed because React
// writes style attributes. Nothing loads from, or talks to, any other origin.
const CSP = [
  "default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'none'", "form-action 'self'",
  "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self'", "connect-src 'self'",
].join("; ");
const SECURITY = {
  "content-security-policy": CSP,
  "strict-transport-security": "max-age=63072000; includeSubDomains; preload",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  "x-robots-tag": "noindex, nofollow, noarchive",
};

async function fileAt(path) {
  try { const s = await stat(path); return s.isFile() ? path : null; } catch { return null; }
}

createServer(async (req, res) => {
  for (const [name, value] of Object.entries(SECURITY)) res.setHeader(name, value);
  // A malformed address (a bad % escape, say) is the visitor's mistake: answer 400, never crash.
  let path, search = "";
  try { const u = new URL(req.url ?? "/", "http://x"); path = decodeURIComponent(u.pathname); search = u.search; }
  catch { res.writeHead(400, { "content-type": "text/plain" }); return res.end("Bad request"); }
  if (path === "/health") { res.writeHead(200, { "content-type": "text/plain" }); return res.end("ok"); }
  if (path === "/" || path === BASE) { res.writeHead(302, { location: BASE + "/" + search }); return res.end(); }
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
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch {
    res.writeHead(500, { "content-type": "text/plain" }); res.end("Server error");
  }
}).on("clientError", (_err, socket) => { if (socket.writable) socket.end("HTTP/1.1 400 Bad Request\r\n\r\n"); }).listen(PORT, () => console.log(`Spelljar on http://localhost:${PORT}${BASE}/`));

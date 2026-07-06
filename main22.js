// server.js — The Reading Room
// A dependency-free Node.js backend: serves the static frontend (HTML/CSS/JS)
// and a small JSON API describing the book catalog.

const http = require("http");
const fs = require("fs");
const path = require("path");
const { sections } = require("./data.js");

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");

const MIME_TYPES = {
  ".html": "text/html; charset=UTF-8",
  ".css": "text/css; charset=UTF-8",
  ".js": "text/javascript; charset=UTF-8",
  ".json": "application/json; charset=UTF-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

// ---------- Small helpers ----------

function sendJSON(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=UTF-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function sendFile(res, filePath) {
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=UTF-8" });
      res.end("404 Not Found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    res.end(content);
  });
}

function buildStats() {
  const totalBooks = sections.reduce((sum, s) => sum + s.books.length, 0);
  return { totalSections: sections.length, totalBooks };
}

// ---------- API route handlers ----------

function handleApi(req, res, urlPath, query) {
  // GET /api/books  -> all sections + books (optionally filtered by ?q=search)
  if (urlPath === "/api/books" && req.method === "GET") {
    const q = (query.get("q") || "").trim().toLowerCase();
    if (!q) {
      return sendJSON(res, 200, { sections });
    }
    const filtered = sections
      .map((section) => ({
        ...section,
        books: section.books.filter(
          (b) =>
            b.title.toLowerCase().includes(q) ||
            b.author.toLowerCase().includes(q) ||
            b.description.toLowerCase().includes(q)
        ),
      }))
      .filter((section) => section.books.length > 0);
    return sendJSON(res, 200, { sections: filtered, query: q });
  }

  // GET /api/sections -> just section metadata (no books), useful for nav
  if (urlPath === "/api/sections" && req.method === "GET") {
    const meta = sections.map(({ id, name, tagline, color, code, books }) => ({
      id,
      name,
      tagline,
      color,
      code,
      count: books.length,
    }));
    return sendJSON(res, 200, { sections: meta });
  }

  // GET /api/books/:sectionId -> a single section with its books
  const sectionMatch = urlPath.match(/^\/api\/books\/([a-zA-Z0-9_-]+)$/);
  if (sectionMatch && req.method === "GET") {
    const section = sections.find((s) => s.id === sectionMatch[1]);
    if (!section) {
      return sendJSON(res, 404, { error: `No section found with id "${sectionMatch[1]}"` });
    }
    return sendJSON(res, 200, section);
  }

  // GET /api/stats -> quick catalog stats
  if (urlPath === "/api/stats" && req.method === "GET") {
    return sendJSON(res, 200, buildStats());
  }

  sendJSON(res, 404, { error: "Unknown API route" });
}

// ---------- Static file serving ----------

function handleStatic(req, res, urlPath) {
  let safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, "");
  if (safePath === "/") safePath = "/index.html";

  const filePath = path.join(PUBLIC_DIR, safePath);

  // Prevent path traversal outside the public directory
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=UTF-8" });
    res.end("403 Forbidden");
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      // Fall back to index.html for unknown paths (simple SPA-friendly behavior)
      sendFile(res, path.join(PUBLIC_DIR, "index.html"));
      return;
    }
    sendFile(res, filePath);
  });
}

// ---------- Server ----------

const server = http.createServer((req, res) => {
  const fullUrl = new URL(req.url, `http://${req.headers.host}`);
  const urlPath = fullUrl.pathname;

  if (urlPath.startsWith("/api/")) {
    handleApi(req, res, urlPath, fullUrl.searchParams);
    return;
  }

  handleStatic(req, res, urlPath);
});

server.listen(PORT, () => {
  console.log(`The Reading Room is open — http://localhost:${PORT}`);
});
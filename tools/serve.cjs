// Serves a folder on 127.0.0.1 (static files only). Usage: node tools/serve.cjs <dir> <port>
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.resolve(process.argv[2] || "dist"), port = +(process.argv[3] || 4795);
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split(/[?#]/)[0]); if (p === "/") p = "/index.html";
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
}).listen(port, "127.0.0.1", () => console.log(`serving ${root} on http://127.0.0.1:${port}`));

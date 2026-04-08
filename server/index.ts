import { createServer } from "node:http";
import { resolve } from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { WebSocketServer } from "ws";
import { Persistence } from "./persistence";
import { DocManager } from "./doc-manager";
import { createHocuspocus } from "./hocuspocus";
import { FuseMount } from "./fuse/index";
import {
  DEFAULT_PORT,
  DEFAULT_DATA_DIR,
  DEFAULT_MOUNT_PATH,
} from "@/lib/constants";

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const port = parseInt(process.env.PORT || String(DEFAULT_PORT), 10);
const dataDir = resolve(process.env.DATA_DIR || DEFAULT_DATA_DIR);
const mountPath = resolve(process.env.MOUNT_PATH || DEFAULT_MOUNT_PATH);

async function main() {
  console.log("Starting Synk...");

  // 1. Initialize persistence & doc manager
  const persistence = new Persistence(dataDir);
  const docManager = new DocManager(persistence);
  console.log(`LevelDB data dir: ${dataDir}`);

  // 2. Initialize Hocuspocus
  const hocuspocus = createHocuspocus(docManager, persistence);

  // 3. Create HTTP server
  const httpServer = createServer(async (req, res) => {
    const url = new URL(req.url || "/", `http://${req.headers.host}`);

    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    // API: GET /api/pages
    if (url.pathname === "/api/pages" && req.method === "GET") {
      const pages = await docManager.listDocs();
      if (url.searchParams.has("snippets")) {
        const results = await Promise.all(
          pages.map(async (name) => ({
            name,
            snippet: await docManager.getDocSnippet(name),
          }))
        );
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(results));
      } else {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(pages));
      }
      return;
    }

    // API: POST /api/pages
    if (url.pathname === "/api/pages" && req.method === "POST") {
      let body = "";
      req.on("data", (chunk: Buffer) => {
        body += chunk.toString();
      });
      await new Promise<void>((resolve) => req.on("end", resolve));
      const { name } = JSON.parse(body) as { name: string };
      await docManager.createDoc(name);
      res.writeHead(201, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ name }));
      return;
    }

    // API: GET /api/pages/:name/content
    if (
      url.pathname.startsWith("/api/pages/") &&
      url.pathname.endsWith("/content") &&
      req.method === "GET"
    ) {
      const name = decodeURIComponent(
        url.pathname.slice("/api/pages/".length, -"/content".length)
      );
      const names = await docManager.listDocs();
      if (!names.includes(name)) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const content = await docManager.getDocContent(name);
      res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(content);
      return;
    }

    // API: PUT /api/pages/:name/content
    if (
      url.pathname.startsWith("/api/pages/") &&
      url.pathname.endsWith("/content") &&
      req.method === "PUT"
    ) {
      const name = decodeURIComponent(
        url.pathname.slice("/api/pages/".length, -"/content".length)
      );
      const names = await docManager.listDocs();
      if (!names.includes(name)) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      let body = "";
      req.on("data", (chunk: Buffer) => {
        body += chunk.toString();
      });
      await new Promise<void>((resolve) => req.on("end", resolve));
      await docManager.setDocContent(name, body);
      res.writeHead(204);
      res.end();
      return;
    }

    // API: DELETE /api/pages/:name
    if (url.pathname.startsWith("/api/pages/") && req.method === "DELETE") {
      const name = decodeURIComponent(url.pathname.slice("/api/pages/".length));
      await docManager.deleteDoc(name);
      res.writeHead(204);
      res.end();
      return;
    }

    // Serve static files from dist/client in production
    const distDir = resolve(import.meta.dirname, "../dist/web-client");
    if (existsSync(distDir)) {
      let filePath = join(distDir, url.pathname);
      if (!extname(filePath)) {
        filePath = join(distDir, "index.html");
      }
      if (existsSync(filePath)) {
        const ext = extname(filePath);
        const contentType = MIME_TYPES[ext] || "application/octet-stream";
        const content = readFileSync(filePath);
        res.writeHead(200, { "Content-Type": contentType });
        res.end(content);
        return;
      }
    }

    res.writeHead(404);
    res.end("Not found");
  });

  // 4. WebSocket
  const wss = new WebSocketServer({ noServer: true });
  httpServer.on("upgrade", (req, socket, head) => {
    wss.handleUpgrade(req, socket, head, (ws) => {
      hocuspocus.handleConnection(ws, req);
    });
  });

  // 5. Listen
  await new Promise<void>((resolve) => {
    httpServer.listen(port, () => resolve());
  });
  console.log(`Server listening on port ${port}`);

  // 6. FUSE (optional)
  let fuseMount: FuseMount | null = null;
  try {
    fuseMount = new FuseMount(mountPath, docManager);
    await fuseMount.mount();
  } catch (err) {
    console.error("Failed to mount FUSE:", err);
    console.log("Continuing without FUSE (browser-only mode)");
  }

  // 7. Graceful shutdown
  const shutdown = async () => {
    console.log("\nShutting down...");
    try {
      if (fuseMount) await fuseMount.unmount();
    } catch (err) {
      console.error("FUSE unmount error:", err);
    }
    try {
      wss.close();
      httpServer.close();
    } catch (err) {
      console.error("Server close error:", err);
    }
    try {
      await docManager.destroy();
    } catch (err) {
      console.error("DocManager destroy error:", err);
    }
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});

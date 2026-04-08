import Fuse from "fuse-native";
import { FILE_EXTENSION } from "@/lib/constants";

const ENOENT = -2;
const EEXIST = -17;
const EIO = -5;

const serverUrl = process.env.SYNK_SERVER || "http://localhost:3000";
const mountPath = process.env.MOUNT_PATH || "./mnt";

function apiUrl(path: string): string {
  return `${serverUrl}${path}`;
}

async function fetchPages(): Promise<string[]> {
  const res = await fetch(apiUrl("/api/pages"));
  if (!res.ok) throw new Error(`Failed to list pages: ${res.status}`);
  return res.json() as Promise<string[]>;
}

async function readPageContent(name: string): Promise<string> {
  const res = await fetch(
    apiUrl(`/api/pages/${encodeURIComponent(name)}/content`)
  );
  if (!res.ok) throw new Error(`Failed to read page: ${res.status}`);
  return res.text();
}

async function writePageContent(name: string, content: string): Promise<void> {
  const res = await fetch(
    apiUrl(`/api/pages/${encodeURIComponent(name)}/content`),
    { method: "PUT", body: content }
  );
  if (!res.ok) throw new Error(`Failed to write page: ${res.status}`);
}

async function createPage(name: string): Promise<void> {
  const res = await fetch(apiUrl("/api/pages"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error(`Failed to create page: ${res.status}`);
}

async function deletePage(name: string): Promise<void> {
  const res = await fetch(
    apiUrl(`/api/pages/${encodeURIComponent(name)}`),
    { method: "DELETE" }
  );
  if (!res.ok) throw new Error(`Failed to delete page: ${res.status}`);
}

function pageNameFromPath(path: string): string | null {
  if (!path.startsWith("/")) return null;
  const name = path.slice(1);
  if (!name.endsWith(FILE_EXTENSION)) return null;
  return name.slice(0, -FILE_EXTENSION.length);
}

// In-memory write buffer per page
const writeBuffers = new Map<string, Buffer>();

const handlers = {
  readdir(path: string, cb: (code: number, names?: string[]) => void) {
    if (path !== "/") return cb(ENOENT);
    fetchPages()
      .then((names) => cb(0, names.map((n) => `${n}${FILE_EXTENSION}`)))
      .catch(() => cb(EIO));
  },

  getattr(path: string, cb: (code: number, stat?: object) => void) {
    if (path === "/") {
      return cb(0, {
        mtime: new Date(),
        atime: new Date(),
        ctime: new Date(),
        nlink: 2,
        size: 4096,
        mode: 0o40755,
        uid: process.getuid?.() ?? 1000,
        gid: process.getgid?.() ?? 1000,
      });
    }

    const name = pageNameFromPath(path);
    if (!name) return cb(ENOENT);

    fetchPages()
      .then((names) => {
        if (!names.includes(name)) return cb(ENOENT);

        // Use write buffer size if available, otherwise fetch content
        const buf = writeBuffers.get(name);
        if (buf) {
          return cb(0, {
            mtime: new Date(),
            atime: new Date(),
            ctime: new Date(),
            nlink: 1,
            size: buf.length,
            mode: 0o100644,
            uid: process.getuid?.() ?? 1000,
            gid: process.getgid?.() ?? 1000,
          });
        }

        readPageContent(name).then((content) => {
          const data = Buffer.from(content, "utf-8");
          cb(0, {
            mtime: new Date(),
            atime: new Date(),
            ctime: new Date(),
            nlink: 1,
            size: data.length,
            mode: 0o100644,
            uid: process.getuid?.() ?? 1000,
            gid: process.getgid?.() ?? 1000,
          });
        }).catch(() => cb(EIO));
      })
      .catch(() => cb(EIO));
  },

  open(path: string, _flags: number, cb: (code: number, fd?: number) => void) {
    const name = pageNameFromPath(path);
    if (!name) return cb(ENOENT);

    fetchPages()
      .then((names) => {
        if (names.includes(name)) cb(0, 42);
        else cb(ENOENT);
      })
      .catch(() => cb(EIO));
  },

  read(
    path: string,
    _fd: number,
    buf: Buffer,
    len: number,
    pos: number,
    cb: (bytesRead: number) => void
  ) {
    const name = pageNameFromPath(path);
    if (!name) return cb(ENOENT);

    // Read from write buffer if available (for read-after-write consistency)
    const writeBuf = writeBuffers.get(name);
    if (writeBuf) {
      if (pos >= writeBuf.length) return cb(0);
      const slice = writeBuf.subarray(pos, pos + len);
      slice.copy(buf);
      return cb(slice.length);
    }

    readPageContent(name)
      .then((content) => {
        const data = Buffer.from(content, "utf-8");
        if (pos >= data.length) return cb(0);
        const slice = data.subarray(pos, pos + len);
        slice.copy(buf);
        cb(slice.length);
      })
      .catch(() => cb(EIO));
  },

  write(
    path: string,
    _fd: number,
    buf: Buffer,
    len: number,
    pos: number,
    cb: (bytesWritten: number) => void
  ) {
    const name = pageNameFromPath(path);
    if (!name) return cb(ENOENT);

    const chunk = buf.subarray(0, len);

    const getBuffer = (): Promise<Buffer> => {
      const existing = writeBuffers.get(name);
      if (existing) return Promise.resolve(existing);
      return readPageContent(name).then((c) => Buffer.from(c, "utf-8"));
    };

    getBuffer()
      .then((currentBuf) => {
        const newSize = Math.max(currentBuf.length, pos + len);
        const newBuf = Buffer.alloc(newSize);
        currentBuf.copy(newBuf);
        chunk.copy(newBuf, pos);
        writeBuffers.set(name, newBuf);
        cb(len);
      })
      .catch(() => cb(EIO));
  },

  truncate(path: string, size: number, cb: (code: number) => void) {
    const name = pageNameFromPath(path);
    if (!name) return cb(ENOENT);

    if (size === 0) {
      writeBuffers.set(name, Buffer.alloc(0));
      cb(0);
    } else {
      const existing = writeBuffers.get(name);
      const handle = (currentBuf: Buffer) => {
        const truncated = currentBuf.subarray(0, size);
        writeBuffers.set(name, Buffer.from(truncated));
        cb(0);
      };
      if (existing) {
        handle(existing);
      } else {
        readPageContent(name)
          .then((c) => handle(Buffer.from(c, "utf-8")))
          .catch(() => cb(EIO));
      }
    }
  },

  release(path: string, _fd: number, cb: (code: number) => void) {
    const name = pageNameFromPath(path);
    if (!name) return cb(0);

    // Flush write buffer on close
    const buf = writeBuffers.get(name);
    if (buf) {
      writeBuffers.delete(name);
      const content = buf.toString("utf-8");
      writePageContent(name, content)
        .then(() => cb(0))
        .catch(() => cb(EIO));
    } else {
      cb(0);
    }
  },

  create(path: string, _mode: number, cb: (code: number, fd?: number) => void) {
    const name = pageNameFromPath(path);
    if (!name) return cb(ENOENT);

    createPage(name)
      .then(() => {
        writeBuffers.set(name, Buffer.alloc(0));
        cb(0, 42);
      })
      .catch(() => cb(EEXIST));
  },

  unlink(path: string, cb: (code: number) => void) {
    const name = pageNameFromPath(path);
    if (!name) return cb(ENOENT);

    writeBuffers.delete(name);
    deletePage(name)
      .then(() => cb(0))
      .catch(() => cb(EIO));
  },
};

const fuse = new Fuse(mountPath, handlers, { force: true, mkdir: true });

fuse.mount((err: Error | null) => {
  if (err) {
    console.error("Failed to mount:", err);
    process.exit(1);
  }
  console.log(`FUSE mounted at ${mountPath} (server: ${serverUrl})`);
});

const shutdown = () => {
  console.log("\nUnmounting...");
  fuse.unmount((err: Error | null) => {
    if (err) console.error("Unmount error:", err);
    else console.log("Unmounted.");
    process.exit(err ? 1 : 0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

import type { DocManager } from "../doc-manager";
import type { BufferCache } from "./buffer-cache";
import { applyTextToYDoc } from "./diff-to-yjs";
import { FILE_EXTENSION } from "@/lib/constants";

interface FuseStat {
  mtime: Date;
  atime: Date;
  ctime: Date;
  nlink: number;
  size: number;
  mode: number;
  uid: number;
  gid: number;
}

const ENOENT = -2;
const EEXIST = -17;

function pageNameFromPath(path: string): string | null {
  if (!path.startsWith("/")) return null;
  const name = path.slice(1);
  if (!name.endsWith(FILE_EXTENSION)) return null;
  return name.slice(0, -FILE_EXTENSION.length);
}

export function createHandlers(docManager: DocManager, bufferCache: BufferCache) {
  let nextFd = 10;

  return {
    readdir(path: string, cb: (code: number, names?: string[]) => void) {
      if (path !== "/") return cb(ENOENT);
      docManager.listDocs().then((names) => {
        const files = names.map((n) => `${n}${FILE_EXTENSION}`);
        cb(0, files);
      }).catch(() => cb(ENOENT));
    },

    getattr(path: string, cb: (code: number, stat?: FuseStat) => void) {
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

      docManager.listDocs().then(async (names) => {
        if (!names.includes(name)) return cb(ENOENT);

        const content = await bufferCache.getContent(name);
        const buf = Buffer.from(content, "utf-8");
        const mtime = docManager.getUpdateTime(name) ?? new Date();
        cb(0, {
          mtime,
          atime: mtime,
          ctime: mtime,
          nlink: 1,
          size: buf.length,
          mode: 0o100644,
          uid: process.getuid?.() ?? 1000,
          gid: process.getgid?.() ?? 1000,
        });
      }).catch(() => cb(ENOENT));
    },

    open(path: string, flags: number, cb: (code: number, fd?: number) => void) {
      const name = pageNameFromPath(path);
      if (!name) return cb(ENOENT);

      docManager.listDocs().then((names) => {
        if (names.includes(name)) {
          cb(0, nextFd++);
        } else {
          cb(ENOENT);
        }
      }).catch(() => cb(ENOENT));
    },

    read(path: string, fd: number, buf: Buffer, len: number, pos: number, cb: (bytesRead: number) => void) {
      const name = pageNameFromPath(path);
      if (!name) return cb(ENOENT);

      bufferCache.getContent(name).then((content) => {
        const data = Buffer.from(content, "utf-8");
        if (pos >= data.length) return cb(0);
        const slice = data.subarray(pos, pos + len);
        slice.copy(buf);
        cb(slice.length);
      }).catch(() => cb(ENOENT));
    },

    write(path: string, fd: number, buf: Buffer, len: number, pos: number, cb: (bytesWritten: number) => void) {
      const name = pageNameFromPath(path);
      if (!name) return cb(ENOENT);

      const chunk = buf.subarray(0, len);

      bufferCache.getContent(name).then((currentContent) => {
        const currentBuf = Buffer.from(currentContent, "utf-8");
        const newSize = Math.max(currentBuf.length, pos + len);
        const newBuf = Buffer.alloc(newSize);
        currentBuf.copy(newBuf);
        chunk.copy(newBuf, pos);

        const newContent = newBuf.toString("utf-8");
        bufferCache.setContent(name, newContent);

        applyTextToYDoc(docManager, name, newContent)
          .then(() => {
            bufferCache.invalidate(name);
            cb(len);
          })
          .catch(() => cb(len));
      }).catch(() => cb(ENOENT));
    },

    create(path: string, mode: number, cb: (code: number, fd?: number) => void) {
      const name = pageNameFromPath(path);
      if (!name) return cb(ENOENT);

      docManager.createDoc(name).then(() => {
        cb(0, nextFd++);
      }).catch(() => cb(EEXIST));
    },

    unlink(path: string, cb: (code: number) => void) {
      const name = pageNameFromPath(path);
      if (!name) return cb(ENOENT);

      bufferCache.remove(name);
      docManager.deleteDoc(name).then(() => {
        cb(0);
      }).catch(() => cb(ENOENT));
    },

    truncate(path: string, size: number, cb: (code: number) => void) {
      const name = pageNameFromPath(path);
      if (!name) return cb(ENOENT);

      const applyTruncate = (newContent: string) => {
        bufferCache.setContent(name, newContent);
        applyTextToYDoc(docManager, name, newContent)
          .then(() => {
            bufferCache.invalidate(name);
            cb(0);
          })
          .catch(() => cb(0));
      };

      if (size === 0) {
        applyTruncate("");
      } else {
        bufferCache.getContent(name).then((content) => {
          const buf = Buffer.from(content, "utf-8");
          const truncated = buf.subarray(0, size).toString("utf-8");
          applyTruncate(truncated);
        }).catch(() => cb(ENOENT));
      }
    },

    release(path: string, fd: number, cb: (code: number) => void) {
      cb(0);
    },
  };
}

import Fuse from "fuse-native";
import type { DocManager } from "../doc-manager";
import { BufferCache } from "./buffer-cache";
import { createHandlers } from "./handlers";

export class FuseMount {
  private fuse: InstanceType<typeof Fuse>;
  private bufferCache: BufferCache;
  private mountPath: string;

  constructor(mountPath: string, docManager: DocManager) {
    this.mountPath = mountPath;
    this.bufferCache = new BufferCache(docManager);
    const handlers = createHandlers(docManager, this.bufferCache);
    this.fuse = new Fuse(mountPath, handlers, { force: true, mkdir: true });
  }

  mount(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.fuse.mount((err: Error | null) => {
        if (err) {
          reject(err);
        } else {
          console.log(`FUSE mounted at ${this.mountPath}`);
          resolve();
        }
      });
    });
  }

  unmount(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.fuse.unmount((err: Error | null) => {
        this.bufferCache.destroy();
        if (err) {
          reject(err);
        } else {
          console.log(`FUSE unmounted from ${this.mountPath}`);
          resolve();
        }
      });
    });
  }
}

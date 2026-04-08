declare module "fuse-native" {
  interface FuseOps {
    readdir?(path: string, cb: (code: number, names?: string[]) => void): void;
    getattr?(path: string, cb: (code: number, stat?: object) => void): void;
    open?(path: string, flags: number, cb: (code: number, fd?: number) => void): void;
    read?(path: string, fd: number, buf: Buffer, len: number, pos: number, cb: (bytesRead: number) => void): void;
    write?(path: string, fd: number, buf: Buffer, len: number, pos: number, cb: (bytesWritten: number) => void): void;
    create?(path: string, mode: number, cb: (code: number, fd?: number) => void): void;
    unlink?(path: string, cb: (code: number) => void): void;
    truncate?(path: string, size: number, cb: (code: number) => void): void;
    release?(path: string, fd: number, cb: (code: number) => void): void;
  }

  interface FuseOpts {
    force?: boolean;
    mkdir?: boolean;
    debug?: boolean;
  }

  class Fuse {
    constructor(mnt: string, ops: FuseOps, opts?: FuseOpts);
    mount(cb: (err: Error | null) => void): void;
    unmount(cb: (err: Error | null) => void): void;
    static ENOENT: number;
    static EEXIST: number;
  }

  export default Fuse;
}

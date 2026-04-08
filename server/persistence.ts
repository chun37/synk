import { LeveldbPersistence } from "y-leveldb";

export class Persistence {
  private ldb: LeveldbPersistence;

  constructor(dataDir: string) {
    this.ldb = new LeveldbPersistence(dataDir);
  }

  async getYDoc(docName: string) {
    return this.ldb.getYDoc(docName);
  }

  async storeUpdate(docName: string, update: Uint8Array) {
    return this.ldb.storeUpdate(docName, update);
  }

  async getAllDocNames(): Promise<string[]> {
    return this.ldb.getAllDocNames();
  }

  async clearDocument(docName: string) {
    return this.ldb.clearDocument(docName);
  }

  async destroy() {
    return this.ldb.destroy();
  }
}

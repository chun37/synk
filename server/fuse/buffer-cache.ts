import * as Y from "yjs";
import { yXmlFragmentToProsemirrorJSON } from "y-prosemirror";
import type { DocManager } from "../doc-manager";
import { PROSEMIRROR_FIELD } from "@/lib/constants";
import { serialize } from "@/lib/scrapbox/serializer";
import type { PMNode } from "@/lib/scrapbox/types";

interface CacheEntry {
  content: string;
  dirty: boolean;
}

export class BufferCache {
  private cache = new Map<string, CacheEntry>();
  private observers = new Map<string, () => void>();
  private docManager: DocManager;

  constructor(docManager: DocManager) {
    this.docManager = docManager;
  }

  async getContent(name: string): Promise<string> {
    const entry = this.cache.get(name);
    if (entry) return entry.content;

    const content = await this.readFromYjs(name);
    this.cache.set(name, { content, dirty: false });
    await this.ensureObserver(name);
    return content;
  }

  async setContent(name: string, content: string) {
    this.cache.set(name, { content, dirty: true });
    await this.ensureObserver(name);
  }

  getBufferedContent(name: string): string | undefined {
    return this.cache.get(name)?.content;
  }

  invalidate(name: string) {
    this.cache.delete(name);
  }

  remove(name: string) {
    this.cache.delete(name);
    const dispose = this.observers.get(name);
    if (dispose) {
      dispose();
      this.observers.delete(name);
    }
  }

  private async readFromYjs(name: string): Promise<string> {
    const doc = await this.docManager.getOrCreateDoc(name);
    const fragment = doc.getXmlFragment(PROSEMIRROR_FIELD);

    if (fragment.length === 0) return "\n";

    try {
      const json = yXmlFragmentToProsemirrorJSON(fragment) as PMNode;
      return serialize(json);
    } catch {
      return "\n";
    }
  }

  private async ensureObserver(name: string) {
    if (this.observers.has(name)) return;

    const doc = await this.docManager.getOrCreateDoc(name);
    const fragment = doc.getXmlFragment(PROSEMIRROR_FIELD);

    const observer = () => {
      const entry = this.cache.get(name);
      if (entry && !entry.dirty) {
        this.cache.delete(name);
      }
    };

    fragment.observeDeep(observer);
    this.observers.set(name, () => fragment.unobserveDeep(observer));
  }

  destroy() {
    for (const [, dispose] of this.observers) {
      dispose();
    }
    this.observers.clear();
    this.cache.clear();
  }
}

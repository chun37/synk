import * as Y from "yjs";
import { yXmlFragmentToProsemirrorJSON } from "y-prosemirror";
import { Persistence } from "./persistence";
import { PROSEMIRROR_FIELD } from "@/lib/constants";
import { serialize } from "@/lib/scrapbox/serializer";
import { applyTextToYDoc } from "./fuse/diff-to-yjs";
import type { PMNode } from "@/lib/scrapbox/types";

export class DocManager {
  private docs = new Map<string, Y.Doc>();
  private persistence: Persistence;
  private updateTimes = new Map<string, Date>();

  constructor(persistence: Persistence) {
    this.persistence = persistence;
  }

  async getOrCreateDoc(name: string): Promise<Y.Doc> {
    const existing = this.docs.get(name);
    if (existing) return existing;

    const doc = await this.persistence.getYDoc(name);
    doc.getXmlFragment(PROSEMIRROR_FIELD);

    doc.on("update", (update: Uint8Array) => {
      this.updateTimes.set(name, new Date());
      this.persistence.storeUpdate(name, update);
    });

    this.docs.set(name, doc);
    return doc;
  }

  async createDoc(name: string): Promise<Y.Doc> {
    if (this.docs.has(name)) {
      return this.docs.get(name)!;
    }
    const doc = await this.getOrCreateDoc(name);
    const fragment = doc.getXmlFragment(PROSEMIRROR_FIELD);

    if (fragment.length === 0) {
      const line = new Y.XmlElement("scrapboxLine");
      line.setAttribute("indent", "0");
      doc.transact(() => {
        fragment.push([line]);
      });
    }

    const state = Y.encodeStateAsUpdate(doc);
    await this.persistence.storeUpdate(name, state);
    return doc;
  }

  async deleteDoc(name: string): Promise<void> {
    const doc = this.docs.get(name);
    if (doc) {
      doc.destroy();
      this.docs.delete(name);
    }
    this.updateTimes.delete(name);
    await this.persistence.clearDocument(name);
  }

  async listDocs(): Promise<string[]> {
    return this.persistence.getAllDocNames();
  }

  async getDocSnippet(name: string, maxLength = 200): Promise<string> {
    const doc = await this.getOrCreateDoc(name);
    const fragment = doc.getXmlFragment(PROSEMIRROR_FIELD);
    const text = this.extractText(fragment);
    return text.length > maxLength ? text.slice(0, maxLength) : text;
  }

  private extractText(node: Y.XmlFragment | Y.XmlElement): string {
    const parts: string[] = [];
    for (let i = 0; i < node.length; i++) {
      const child = node.get(i);
      if (child instanceof Y.XmlText) {
        const delta = child.toDelta() as { insert: string }[];
        parts.push(delta.map((d) => d.insert).join(""));
      } else if (child instanceof Y.XmlElement) {
        parts.push(this.extractText(child));
      }
    }
    return parts.join("\n");
  }

  async getDocContent(name: string): Promise<string> {
    const doc = await this.getOrCreateDoc(name);
    const fragment = doc.getXmlFragment(PROSEMIRROR_FIELD);
    if (fragment.length === 0) return "\n";
    try {
      const json = yXmlFragmentToProsemirrorJSON(fragment) as PMNode;
      return serialize(json);
    } catch {
      return "\n";
    }
  }

  async setDocContent(name: string, content: string): Promise<void> {
    await applyTextToYDoc(this, name, content);
  }

  getLoadedDoc(name: string): Y.Doc | undefined {
    return this.docs.get(name);
  }

  getUpdateTime(name: string): Date | undefined {
    return this.updateTimes.get(name);
  }

  async destroy(): Promise<void> {
    for (const [, doc] of this.docs) {
      doc.destroy();
    }
    this.docs.clear();
    this.updateTimes.clear();
    await this.persistence.destroy();
  }
}

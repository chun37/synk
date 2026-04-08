import * as Y from "yjs";
import { prosemirrorJSONToYDoc } from "y-prosemirror";
import type { DocManager } from "../doc-manager";
import { PROSEMIRROR_FIELD } from "@/lib/constants";
import { parse } from "@/lib/scrapbox/parser";
import { schema } from "@/lib/schema";

/**
 * Apply new Scrapbox text content to a Yjs document.
 */
export async function applyTextToYDoc(
  docManager: DocManager,
  name: string,
  newText: string
): Promise<void> {
  const doc = await docManager.getOrCreateDoc(name);
  const fragment = doc.getXmlFragment(PROSEMIRROR_FIELD);

  const pmJson = parse(newText);
  const tempDoc = prosemirrorJSONToYDoc(schema, pmJson, PROSEMIRROR_FIELD);
  const tempFragment = tempDoc.getXmlFragment(PROSEMIRROR_FIELD);

  doc.transact(() => {
    while (fragment.length > 0) {
      fragment.delete(0, 1);
    }

    const tempContent: Y.XmlElement[] = [];
    for (let i = 0; i < tempFragment.length; i++) {
      const item = tempFragment.get(i);
      if (item instanceof Y.XmlElement) {
        tempContent.push(item.clone());
      } else if (item instanceof Y.XmlText) {
        tempContent.push(item.clone() as unknown as Y.XmlElement);
      }
    }

    for (const item of tempContent) {
      fragment.push([item]);
    }
  }, "fuse");

  tempDoc.destroy();
}

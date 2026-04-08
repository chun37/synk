import { Hocuspocus } from "@hocuspocus/server";
import * as Y from "yjs";
import type { DocManager } from "./doc-manager";
import type { Persistence } from "./persistence";

export function createHocuspocus(
  docManager: DocManager,
  persistence: Persistence
): Hocuspocus {
  return new Hocuspocus({
    quiet: true,

    async onLoadDocument({ document, documentName }) {
      const managed = await docManager.getOrCreateDoc(documentName);

      // Sync managed → hocuspocus document
      const managedState = Y.encodeStateAsUpdate(managed);
      Y.applyUpdate(document, managedState);

      // Sync hocuspocus document → managed (in case client had offline edits)
      const hocusState = Y.encodeStateAsUpdate(document);
      Y.applyUpdate(managed, hocusState);

      // Bidirectional live sync
      document.on("update", (update: Uint8Array, origin: unknown) => {
        if (origin !== "doc-manager") {
          Y.applyUpdate(managed, update, "hocuspocus");
        }
      });

      managed.on("update", (update: Uint8Array, origin: unknown) => {
        if (origin !== "hocuspocus") {
          Y.applyUpdate(document, update, "doc-manager");
        }
      });
    },

    async onStoreDocument({ documentName, document }) {
      const state = Y.encodeStateAsUpdate(document);
      await persistence.storeUpdate(documentName, state);
    },
  });
}

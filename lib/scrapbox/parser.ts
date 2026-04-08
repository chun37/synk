import type { PMNode } from "./types";
import { parseBlocks } from "./block-parser";
import { parseInline } from "./inline-parser";

/**
 * Parse Scrapbox notation text into ProseMirror-compatible JSON.
 */
export function parse(text: string): PMNode {
  const blocks = parseBlocks(text);
  const content: PMNode[] = [];

  for (const block of blocks) {
    if (block.type === "codeBlock") {
      content.push({
        type: "codeBlock",
        attrs: { filename: block.filename },
        content: block.content ? [{ type: "text", text: block.content }] : undefined,
      });
    } else {
      const inlineNodes = parseInline(block.content);
      content.push({
        type: "scrapboxLine",
        attrs: { indent: block.indent },
        content: inlineNodes.length > 0 ? inlineNodes : undefined,
      });
    }
  }

  return { type: "doc", content };
}

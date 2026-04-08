import type { PMNode } from "./types";

/**
 * Serialize ProseMirror JSON doc to Scrapbox notation text.
 */
export function serialize(doc: PMNode): string {
  if (!doc.content) return "\n";

  const lines: string[] = [];

  for (const node of doc.content) {
    if (node.type === "codeBlock") {
      const filename = (node.attrs?.filename as string) || "";
      lines.push(`code:${filename}`);
      const text = getTextContent(node);
      if (text) {
        for (const codeLine of text.split("\n")) {
          lines.push(` ${codeLine}`);
        }
      }
    } else if (node.type === "scrapboxLine") {
      const indent = (node.attrs?.indent as number) || 0;
      const prefix = " ".repeat(indent);
      const inlineText = serializeInline(node.content || []);
      lines.push(`${prefix}${inlineText}`);
    }
  }

  return lines.join("\n") + "\n";
}

function serializeInline(nodes: PMNode[]): string {
  let result = "";
  for (const node of nodes) {
    if (node.type !== "text" || !node.text) continue;
    result += node.text;
  }
  return result;
}

function getTextContent(node: PMNode): string {
  if (node.text) return node.text;
  if (!node.content) return "";
  return node.content.map(getTextContent).join("");
}

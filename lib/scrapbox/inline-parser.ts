import type { PMNode } from "./types";

export function parseInline(text: string): PMNode[] {
  if (text === "") return [];

  const nodes: PMNode[] = [];
  let i = 0;

  while (i < text.length) {
    // [link]
    if (text[i] === "[") {
      const closeIdx = text.indexOf("]", i + 1);
      if (closeIdx !== -1) {
        const page = text.slice(i + 1, closeIdx);
        if (page.length > 0) {
          nodes.push({
            type: "text",
            text: `[${page}]`,
            marks: [{ type: "link", attrs: { page } }],
          });
          i = closeIdx + 1;
          continue;
        }
      }
    }

    // `code`
    if (text[i] === "`") {
      const closeIdx = text.indexOf("`", i + 1);
      if (closeIdx !== -1) {
        const code = text.slice(i + 1, closeIdx);
        if (code.length > 0) {
          nodes.push({
            type: "text",
            text: `\`${code}\``,
            marks: [{ type: "code" }],
          });
          i = closeIdx + 1;
          continue;
        }
      }
    }

    // #hashtag
    if (text[i] === "#" && (i === 0 || text[i - 1] === " ")) {
      let end = i + 1;
      while (end < text.length && text[end] !== " ") {
        end++;
      }
      if (end > i + 1) {
        const tag = text.slice(i + 1, end);
        nodes.push({
          type: "text",
          text: `#${tag}`,
          marks: [{ type: "hashtag", attrs: { tag } }],
        });
        i = end;
        continue;
      }
    }

    // Plain text: collect until next special character
    let end = i + 1;
    while (end < text.length) {
      if (text[end] === "[" || text[end] === "`") break;
      if (text[end] === "#" && text[end - 1] === " ") break;
      end++;
    }
    nodes.push({ type: "text", text: text.slice(i, end) });
    i = end;
  }

  return mergeAdjacentText(nodes);
}

function mergeAdjacentText(nodes: PMNode[]): PMNode[] {
  const result: PMNode[] = [];
  for (const node of nodes) {
    const last = result[result.length - 1];
    if (
      last &&
      last.type === "text" &&
      node.type === "text" &&
      !last.marks?.length &&
      !node.marks?.length
    ) {
      last.text = (last.text || "") + (node.text || "");
    } else {
      result.push(node);
    }
  }
  return result;
}

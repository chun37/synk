import type { Block } from "./types";

export function parseBlocks(text: string): Block[] {
  const lines = text.split("\n");
  const blocks: Block[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Skip trailing empty line
    if (i === lines.length - 1 && line === "") break;

    const indent = countIndent(line);
    const content = line.slice(indent);

    // Check for code block start: "code:filename"
    const codeMatch = content.match(/^code:(.+)$/);
    if (codeMatch) {
      const filename = codeMatch[1];
      const codeLines: string[] = [];
      i++;

      // Collect code lines: lines indented more than the code block header
      while (i < lines.length) {
        const codeLine = lines[i];
        // Skip trailing empty line from split
        if (i === lines.length - 1 && codeLine === "") break;
        const codeLineIndent = countIndent(codeLine);
        // Code lines must be indented deeper than the header line
        if (codeLineIndent > indent) {
          // Remove the extra indent (indent + 1)
          codeLines.push(codeLine.slice(indent + 1));
          i++;
        } else {
          break;
        }
      }

      blocks.push({
        type: "codeBlock",
        filename,
        content: codeLines.join("\n"),
        indent,
      });
      continue;
    }

    blocks.push({
      type: "scrapboxLine",
      indent,
      content,
    });
    i++;
  }

  // Ensure at least one block
  if (blocks.length === 0) {
    blocks.push({ type: "scrapboxLine", indent: 0, content: "" });
  }

  return blocks;
}

function countIndent(line: string): number {
  let count = 0;
  for (const ch of line) {
    if (ch === " ") count++;
    else break;
  }
  return count;
}

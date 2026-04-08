import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { EditorState } from "@tiptap/pm/state";

function buildDecorations(state: EditorState): DecorationSet {
  if (state.doc.childCount === 0) return DecorationSet.empty;

  // Find the active line (the line containing the cursor)
  let activeLineStart = -1;
  let activeLineEnd = -1;
  if (state.selection.$head) {
    const { $head } = state.selection;
    let depth = $head.depth;
    while (depth > 0 && $head.node(depth).type.name !== "scrapboxLine") {
      depth--;
    }
    if (depth > 0) {
      activeLineStart = $head.start(depth);
      activeLineEnd = $head.end(depth);
    }
  }

  const decorations: Decoration[] = [];

  // Walk all lines and hide delimiters on non-active lines
  state.doc.forEach((lineNode, lineOffset) => {
    if (lineNode.type.name !== "scrapboxLine") return;
    const lineStart = lineOffset + 1; // +1 to enter the node
    const isActive = lineStart === activeLineStart;
    if (isActive) return; // Show delimiters on active line

    lineNode.forEach((child, childOffset) => {
      const from = lineStart + childOffset;
      const to = from + child.nodeSize;

      for (const mark of child.marks) {
        if (mark.type.name === "link") {
          // Hide [ and ]
          decorations.push(
            Decoration.inline(from, from + 1, { class: "syntax-hidden" }),
            Decoration.inline(to - 1, to, { class: "syntax-hidden" }),
          );
        } else if (mark.type.name === "code") {
          // Hide ` and `
          decorations.push(
            Decoration.inline(from, from + 1, { class: "syntax-hidden" }),
            Decoration.inline(to - 1, to, { class: "syntax-hidden" }),
          );
        }
      }
    });
  });

  if (decorations.length === 0) return DecorationSet.empty;
  return DecorationSet.create(state.doc, decorations);
}

export const ActiveLineDecorations = Extension.create({
  name: "activeLineDecorations",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("activeLineDecorations"),
        state: {
          init(_, state) {
            return buildDecorations(state);
          },
          apply(tr, oldDecorations, _oldState, newState) {
            if (!tr.selectionSet && !tr.docChanged) return oldDecorations;
            return buildDecorations(newState);
          },
        },
        props: {
          decorations(state) {
            return this.getState(state);
          },
        },
      }),
    ];
  },
});

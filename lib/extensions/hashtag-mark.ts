import { Mark, mergeAttributes, InputRule } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";

/** A text node with a hashtag mark is valid only if it matches #nonspace */
export function isValidHashtagText(text: string): boolean {
  return /^#\S+$/.test(text);
}

export const Hashtag = Mark.create({
  name: "hashtag",
  inclusive: false,

  addAttributes() {
    return {
      tag: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-tag"),
        renderHTML: (attributes) => ({
          "data-type": "hashtag",
          "data-tag": attributes.tag,
          class: "hashtag",
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-type='hashtag']" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes), 0];
  },

  addInputRules() {
    return [
      new InputRule({
        // Match #tag followed by space. The tag text (#xxx) is in group 1.
        find: /(?:^|\s)(#(\S+))\s$/,
        handler: ({ state, range, match }) => {
          // Don't fire when inserting a space inside existing text
          const $to = state.doc.resolve(range.to);
          const blockEnd = $to.end();
          if (range.to < blockEnd) return;

          const tag = match[2];
          const hashtagText = match[1]; // "#tag"
          const { tr } = state;

          // Find the position of "#tag" within the full match
          const fullMatch = match[0];
          const textStart = range.from + fullMatch.indexOf(hashtagText);
          const textEnd = textStart + hashtagText.length;

          // Delete the trailing space
          tr.delete(textEnd, range.to);

          // Apply the hashtag mark to "#tag"
          const mark = this.type.create({ tag });
          tr.addMark(textStart, textEnd, mark);
          tr.removeStoredMark(this.type);
        },
      }),
    ];
  },

  addProseMirrorPlugins() {
    const hashtagType = this.type;
    return [
      new Plugin({
        key: new PluginKey("hashtagAutoConfirm"),
        appendTransaction(transactions, _oldState, newState) {
          // Auto-confirm #tag text when cursor moves away from it
          if (!transactions.some((tr) => tr.selectionSet || tr.docChanged))
            return null;

          const { selection } = newState;
          const cursorPos = selection.from;
          const tr = newState.tr;
          let modified = false;

          newState.doc.descendants((node, pos) => {
            if (!node.isText) return;
            // Skip nodes that already have a hashtag mark
            if (node.marks.some((m) => m.type === hashtagType)) return;

            const text = node.text || "";
            // Find #tag patterns in plain text
            const re = /(?:^|\s)(#\S+)/g;
            let m;
            while ((m = re.exec(text)) !== null) {
              const hashStart = pos + m.index + (m[0].length - m[1].length);
              const hashEnd = hashStart + m[1].length;
              // Only confirm if cursor is NOT inside this tag text
              if (cursorPos > hashStart && cursorPos <= hashEnd) continue;
              const tag = m[1].slice(1); // remove #
              if (!tag) continue;
              tr.addMark(hashStart, hashEnd, hashtagType.create({ tag }));
              modified = true;
            }
          });

          return modified ? tr : null;
        },
      }),
      new Plugin({
        key: new PluginKey("hashtagClick"),
        props: {
          handleClick: (view, pos, event) => {
            const target = event.target as HTMLElement;
            const hashtag = target.closest("span[data-type='hashtag']");
            if (!hashtag) return false;

            const text = hashtag.textContent || "";
            if (!text.startsWith("#")) return false;

            event.preventDefault();
            const page = text.slice(1);
            if (page) {
              window.dispatchEvent(
                new CustomEvent("wiki-navigate", { detail: { page } })
              );
            }
            return true;
          },
        },
        appendTransaction(transactions, _oldState, newState) {
          if (!transactions.some((tr) => tr.docChanged)) return null;

          const tr = newState.tr;
          let modified = false;

          // Pass 1: Fix invalid marks (split/remove)
          newState.doc.descendants((node, pos) => {
            if (!node.isText) return;
            const mark = node.marks.find((m) => m.type === hashtagType);
            if (!mark) return;

            const text = node.text || "";
            if (isValidHashtagText(text)) return;

            // Check if the text starts with a valid #tag prefix
            const prefixMatch = text.match(/^#\S+/);
            if (prefixMatch) {
              // Keep mark on the valid prefix, remove from the rest
              const validEnd = pos + prefixMatch[0].length;
              const newTag = prefixMatch[0].slice(1); // remove #
              tr.removeMark(pos, pos + node.nodeSize, hashtagType);
              tr.addMark(pos, validEnd, hashtagType.create({ tag: newTag }));
            } else {
              // No valid prefix — remove mark entirely
              tr.removeMark(pos, pos + node.nodeSize, hashtagType);
            }
            modified = true;
          });

          // Pass 2: Merge hashtag mark with adjacent unmarked text
          // e.g. "#タグ"(marked) + "テスト"(plain) → "#タグテスト"(marked)
          const doc = modified ? tr.doc : newState.doc;
          doc.descendants((node, pos) => {
            if (!node.isTextblock) return;
            let prevMarkedEnd: number | null = null;
            let prevMarkTag: string | null = null;
            node.forEach((child, offset) => {
              const childPos = pos + 1 + offset;
              const hasMark = child.marks.some(
                (m) => m.type === hashtagType
              );
              if (hasMark && child.isText && isValidHashtagText(child.text || "")) {
                prevMarkedEnd = childPos + child.nodeSize;
                prevMarkTag = (child.text || "").slice(1); // without #
              } else if (
                prevMarkedEnd !== null &&
                childPos === prevMarkedEnd &&
                child.isText &&
                !hasMark
              ) {
                // Adjacent unmarked text right after a hashtag mark
                const extra = child.text || "";
                const contMatch = extra.match(/^\S+/);
                if (contMatch) {
                  const extendEnd = childPos + contMatch[0].length;
                  const newTag = prevMarkTag + contMatch[0];
                  // Extend the mark from the original start to cover continuation
                  const markStart = prevMarkedEnd - prevMarkTag!.length - 1; // -1 for #
                  tr.addMark(
                    markStart,
                    extendEnd,
                    hashtagType.create({ tag: newTag })
                  );
                  modified = true;
                  // Update for further chaining
                  if (contMatch[0].length === extra.length) {
                    prevMarkedEnd = extendEnd;
                    prevMarkTag = newTag;
                  } else {
                    prevMarkedEnd = null;
                    prevMarkTag = null;
                  }
                } else {
                  prevMarkedEnd = null;
                  prevMarkTag = null;
                }
              } else {
                prevMarkedEnd = null;
                prevMarkTag = null;
              }
            });
          });

          return modified ? tr : null;
        },
      }),
    ];
  },
});

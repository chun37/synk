import { Mark, mergeAttributes } from "@tiptap/core";
import { Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";

export const WikiLink = Mark.create({
  name: "link",
  inclusive: false,

  addAttributes() {
    return {
      page: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-page"),
        renderHTML: (attributes) => ({
          "data-type": "wiki-link",
          "data-page": attributes.page,
          // No href — navigation is handled by ProseMirror plugin below
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "a[data-type='wiki-link']" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["a", mergeAttributes(HTMLAttributes), 0];
  },

  addProseMirrorPlugins() {
    const linkType = this.type;
    return [
      // When ] is typed, check for a matching [ and apply link mark
      new Plugin({
        key: new PluginKey("wikiLinkInput"),
        props: {
          handleTextInput(view, from, _to, text) {
            if (text !== "]") return false;
            const { state } = view;
            const $from = state.doc.resolve(from);
            const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, "\ufffc");
            const bracketIdx = textBefore.lastIndexOf("[");
            if (bracketIdx === -1) return false;
            const page = textBefore.slice(bracketIdx + 1);
            if (page.length === 0) return false;

            const lineStart = from - $from.parentOffset;
            const markFrom = lineStart + bracketIdx;
            const markTo = from + 1; // after the ] we're about to insert
            const tr = state.tr;
            tr.insertText("]", from, from);
            tr.addMark(markFrom, markTo, linkType.create({ page }));
            view.dispatch(tr);
            return true;
          },
        },
      }),
      // Remove link mark when brackets are missing
      new Plugin({
        key: new PluginKey("wikiLinkGuard"),
        appendTransaction(transactions, _oldState, newState) {
          if (!transactions.some(tr => tr.docChanged)) return null;
          let tr: Transaction | null = null;
          newState.doc.descendants((node, pos) => {
            if (!node.isText) return;
            const linkMark = node.marks.find(m => m.type === linkType);
            if (!linkMark) return;
            const text = node.text!;
            if (!text.startsWith("[") || !text.endsWith("]")) {
              if (!tr) tr = newState.tr;
              tr.removeMark(pos, pos + node.nodeSize, linkType);
            }
          });
          return tr;
        },
      }),
      new Plugin({
        key: new PluginKey("wikiLinkClick"),
        props: {
          handleClick: (view, pos, event) => {
            const target = event.target as HTMLElement;
            const link = target.closest("a[data-type='wiki-link']");
            if (!link) return false;

            event.preventDefault();
            const page = link.getAttribute("data-page");
            if (page) {
              // Dispatch a custom event that index.ts listens for
              window.dispatchEvent(
                new CustomEvent("wiki-navigate", { detail: { page } })
              );
            }
            return true;
          },
        },
      }),
    ];
  },
});

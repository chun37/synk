import { Mark } from "@tiptap/core";
import { Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";

export const InlineCode = Mark.create({
  name: "code",
  inclusive: false,

  parseHTML() {
    return [{ tag: "code" }];
  },

  renderHTML() {
    return ["code", 0];
  },

  addProseMirrorPlugins() {
    const codeType = this.type;
    return [
      // Remove code mark when backticks are missing
      new Plugin({
        key: new PluginKey("inlineCodeGuard"),
        appendTransaction(transactions, _oldState, newState) {
          if (!transactions.some(tr => tr.docChanged)) return null;
          let tr: Transaction | null = null;
          newState.doc.descendants((node, pos) => {
            if (!node.isText) return;
            const codeMark = node.marks.find(m => m.type === codeType);
            if (!codeMark) return;
            const text = node.text!;
            if (!text.startsWith("`") || !text.endsWith("`")) {
              if (!tr) tr = newState.tr;
              tr.removeMark(pos, pos + node.nodeSize, codeType);
            }
          });
          return tr;
        },
      }),
      new Plugin({
        key: new PluginKey("inlineCodeInput"),
        props: {
          handleTextInput(view, from, _to, text) {
            if (text !== "`") return false;
            const { state } = view;
            const $from = state.doc.resolve(from);
            const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, "\ufffc");
            const backtickIdx = textBefore.lastIndexOf("`");
            if (backtickIdx === -1) return false;
            const code = textBefore.slice(backtickIdx + 1);
            if (code.length === 0) return false;

            const lineStart = from - $from.parentOffset;
            const markFrom = lineStart + backtickIdx;
            const markTo = from + 1; // after the ` we're about to insert
            const tr = state.tr;
            tr.insertText("`", from, from);
            tr.addMark(markFrom, markTo, codeType.create());
            view.dispatch(tr);
            return true;
          },
        },
      }),
    ];
  },
});

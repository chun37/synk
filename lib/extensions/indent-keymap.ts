import { Extension } from "@tiptap/core";

export const IndentKeymap = Extension.create({
  name: "indentKeymap",

  addKeyboardShortcuts() {
    return {
      Tab: () => {
        const { state, dispatch } = this.editor.view;
        const { selection } = state;
        const node = state.doc.nodeAt(selection.$from.before(1));
        if (node?.type.name === "scrapboxLine") {
          const pos = selection.$from.before(1);
          const tr = state.tr.setNodeMarkup(pos, undefined, {
            ...node.attrs,
            indent: node.attrs.indent + 1,
          });
          dispatch(tr);
          return true;
        }
        return false;
      },
      "Shift-Tab": () => {
        const { state, dispatch } = this.editor.view;
        const { selection } = state;
        const node = state.doc.nodeAt(selection.$from.before(1));
        if (node?.type.name === "scrapboxLine" && node.attrs.indent > 0) {
          const pos = selection.$from.before(1);
          const tr = state.tr.setNodeMarkup(pos, undefined, {
            ...node.attrs,
            indent: node.attrs.indent - 1,
          });
          dispatch(tr);
          return true;
        }
        return false;
      },
    };
  },
});

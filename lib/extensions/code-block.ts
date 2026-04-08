import { Node, mergeAttributes } from "@tiptap/core";

export const ScrapboxCodeBlock = Node.create({
  name: "codeBlock",
  group: "block",
  content: "text*",
  code: true,
  marks: "",

  addAttributes() {
    return {
      filename: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-filename") || "",
        renderHTML: (attributes) => ({
          "data-filename": attributes.filename,
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "pre", preserveWhitespace: "full" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["pre", mergeAttributes(HTMLAttributes), ["code", 0]];
  },
});

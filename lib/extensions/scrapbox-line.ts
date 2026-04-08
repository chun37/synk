import { Node, mergeAttributes } from "@tiptap/core";

export const ScrapboxLine = Node.create({
  name: "scrapboxLine",
  group: "block",
  content: "inline*",

  addAttributes() {
    return {
      indent: {
        default: 0,
        parseHTML: (element) =>
          parseInt(element.getAttribute("data-indent") || "0", 10),
        renderHTML: (attributes) => ({
          "data-indent": attributes.indent,
          style: `padding-left: ${attributes.indent * 1.5}em`,
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-type='scrapbox-line']" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes({ "data-type": "scrapbox-line" }, HTMLAttributes),
      0,
    ];
  },
});

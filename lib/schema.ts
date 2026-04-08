import { Schema } from "prosemirror-model";

export const schema = new Schema({
  nodes: {
    doc: {
      content: "(scrapboxLine | codeBlock)*",
    },
    scrapboxLine: {
      attrs: { indent: { default: 0 } },
      content: "inline*",
      group: "block",
      parseDOM: [
        {
          tag: "div[data-type='scrapbox-line']",
          getAttrs: (dom) => ({
            indent: parseInt(
              (dom as HTMLElement).getAttribute("data-indent") || "0",
              10
            ),
          }),
        },
      ],
      toDOM(node) {
        return [
          "div",
          {
            "data-type": "scrapbox-line",
            "data-indent": node.attrs.indent,
            style: `padding-left: ${node.attrs.indent * 1.5}em`,
          },
          0,
        ];
      },
    },
    codeBlock: {
      attrs: { filename: { default: "" } },
      content: "text*",
      group: "block",
      code: true,
      marks: "",
      parseDOM: [
        {
          tag: "pre",
          getAttrs: (dom) => ({
            filename:
              (dom as HTMLElement).getAttribute("data-filename") || "",
          }),
          preserveWhitespace: "full" as const,
        },
      ],
      toDOM(node) {
        return [
          "pre",
          { "data-filename": node.attrs.filename },
          ["code", 0],
        ];
      },
    },
    text: { group: "inline" },
  },
  marks: {
    link: {
      attrs: { page: {} },
      parseDOM: [
        {
          tag: "a[data-type='wiki-link']",
          getAttrs: (dom) => ({
            page: (dom as HTMLElement).getAttribute("data-page"),
          }),
        },
      ],
      toDOM(mark) {
        return [
          "a",
          {
            "data-type": "wiki-link",
            "data-page": mark.attrs.page,
            href: `/${encodeURIComponent(mark.attrs.page)}`,
          },
        ];
      },
    },
    code: {
      parseDOM: [{ tag: "code" }],
      toDOM() {
        return ["code", 0];
      },
    },
    hashtag: {
      attrs: { tag: {} },
      parseDOM: [
        {
          tag: "span[data-type='hashtag']",
          getAttrs: (dom) => ({
            tag: (dom as HTMLElement).getAttribute("data-tag"),
          }),
        },
      ],
      toDOM(mark) {
        return [
          "span",
          {
            "data-type": "hashtag",
            "data-tag": mark.attrs.tag,
            class: "hashtag",
          },
        ];
      },
    },
  },
});

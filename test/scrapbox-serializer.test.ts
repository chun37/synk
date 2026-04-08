import { describe, it, expect } from "vitest";
import { serialize } from "@/lib/scrapbox/serializer";
import type { PMNode } from "@/lib/scrapbox/types";

describe("Scrapbox serializer", () => {
  it("serializes empty doc", () => {
    const doc: PMNode = { type: "doc", content: [] };
    expect(serialize(doc)).toBe("\n");
  });

  it("serializes a simple line", () => {
    const doc: PMNode = {
      type: "doc",
      content: [
        {
          type: "scrapboxLine",
          attrs: { indent: 0 },
          content: [{ type: "text", text: "hello" }],
        },
      ],
    };
    expect(serialize(doc)).toBe("hello\n");
  });

  it("serializes indented lines", () => {
    const doc: PMNode = {
      type: "doc",
      content: [
        {
          type: "scrapboxLine",
          attrs: { indent: 0 },
          content: [{ type: "text", text: "top" }],
        },
        {
          type: "scrapboxLine",
          attrs: { indent: 2 },
          content: [{ type: "text", text: "nested" }],
        },
      ],
    };
    expect(serialize(doc)).toBe("top\n  nested\n");
  });

  it("serializes links", () => {
    const doc: PMNode = {
      type: "doc",
      content: [
        {
          type: "scrapboxLine",
          attrs: { indent: 0 },
          content: [
            { type: "text", text: "see " },
            {
              type: "text",
              text: "[ページA]",
              marks: [{ type: "link", attrs: { page: "ページA" } }],
            },
          ],
        },
      ],
    };
    expect(serialize(doc)).toBe("see [ページA]\n");
  });

  it("serializes inline code", () => {
    const doc: PMNode = {
      type: "doc",
      content: [
        {
          type: "scrapboxLine",
          attrs: { indent: 0 },
          content: [
            { type: "text", text: "use " },
            {
              type: "text",
              text: "`console.log`",
              marks: [{ type: "code" }],
            },
          ],
        },
      ],
    };
    expect(serialize(doc)).toBe("use `console.log`\n");
  });

  it("serializes hashtags", () => {
    const doc: PMNode = {
      type: "doc",
      content: [
        {
          type: "scrapboxLine",
          attrs: { indent: 0 },
          content: [
            {
              type: "text",
              text: "#タグ",
              marks: [{ type: "hashtag", attrs: { tag: "タグ" } }],
            },
          ],
        },
      ],
    };
    expect(serialize(doc)).toBe("#タグ\n");
  });

  it("serializes code blocks", () => {
    const doc: PMNode = {
      type: "doc",
      content: [
        {
          type: "codeBlock",
          attrs: { filename: "hello.js" },
          content: [{ type: "text", text: "console.log('hi')\nreturn 1" }],
        },
      ],
    };
    expect(serialize(doc)).toBe("code:hello.js\n console.log('hi')\n return 1\n");
  });
});

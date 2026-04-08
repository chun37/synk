import { describe, it, expect } from "vitest";
import { parse } from "@/lib/scrapbox/parser";

describe("Scrapbox parser", () => {
  it("parses empty text as single empty line", () => {
    const doc = parse("");
    expect(doc).toEqual({
      type: "doc",
      content: [{ type: "scrapboxLine", attrs: { indent: 0 } }],
    });
  });

  it("parses a simple line", () => {
    const doc = parse("hello world\n");
    expect(doc).toEqual({
      type: "doc",
      content: [
        {
          type: "scrapboxLine",
          attrs: { indent: 0 },
          content: [{ type: "text", text: "hello world" }],
        },
      ],
    });
  });

  it("parses indented lines", () => {
    const doc = parse("top\n one\n  two\n");
    expect(doc.content).toHaveLength(3);
    expect(doc.content![0].attrs).toEqual({ indent: 0 });
    expect(doc.content![1].attrs).toEqual({ indent: 1 });
    expect(doc.content![2].attrs).toEqual({ indent: 2 });
  });

  it("parses [link]", () => {
    const doc = parse("see [ページA]\n");
    const line = doc.content![0];
    expect(line.content).toEqual([
      { type: "text", text: "see " },
      {
        type: "text",
        text: "[ページA]",
        marks: [{ type: "link", attrs: { page: "ページA" } }],
      },
    ]);
  });

  it("parses `inline code`", () => {
    const doc = parse("use `console.log`\n");
    const line = doc.content![0];
    expect(line.content).toEqual([
      { type: "text", text: "use " },
      {
        type: "text",
        text: "`console.log`",
        marks: [{ type: "code" }],
      },
    ]);
  });

  it("parses #hashtag", () => {
    const doc = parse("#タグ\n");
    const line = doc.content![0];
    expect(line.content).toEqual([
      {
        type: "text",
        text: "#タグ",
        marks: [{ type: "hashtag", attrs: { tag: "タグ" } }],
      },
    ]);
  });

  it("parses code block", () => {
    const doc = parse("code:hello.js\n console.log('hi')\n return 1\n");
    expect(doc.content).toHaveLength(1);
    const block = doc.content![0];
    expect(block.type).toBe("codeBlock");
    expect(block.attrs).toEqual({ filename: "hello.js" });
    expect(block.content).toEqual([
      { type: "text", text: "console.log('hi')\nreturn 1" },
    ]);
  });

  it("parses mixed content", () => {
    const doc = parse("first line\ncode:test.py\n print('hello')\nsecond line\n");
    expect(doc.content).toHaveLength(3);
    expect(doc.content![0].type).toBe("scrapboxLine");
    expect(doc.content![1].type).toBe("codeBlock");
    expect(doc.content![2].type).toBe("scrapboxLine");
  });
});

import { describe, it, expect } from "vitest";
import { isValidHashtagText } from "@/lib/extensions/hashtag-mark";
import { schema } from "@/lib/schema";
import { EditorState, Plugin, PluginKey } from "prosemirror-state";
import type { MarkType } from "prosemirror-model";

// -- Pure validation tests --

describe("isValidHashtagText", () => {
  it("accepts #tag", () => {
    expect(isValidHashtagText("#tag")).toBe(true);
  });

  it("accepts #タグ", () => {
    expect(isValidHashtagText("#タグ")).toBe(true);
  });

  it("accepts #タグテスト (no space)", () => {
    expect(isValidHashtagText("#タグテスト")).toBe(true);
  });

  it("rejects text without # prefix", () => {
    expect(isValidHashtagText("テスト")).toBe(false);
  });

  it("rejects empty string", () => {
    expect(isValidHashtagText("")).toBe(false);
  });

  it("rejects # alone", () => {
    expect(isValidHashtagText("#")).toBe(false);
  });

  it("rejects text with space after #", () => {
    expect(isValidHashtagText("#タグ テスト")).toBe(false);
  });

  it("rejects text with space before #", () => {
    expect(isValidHashtagText(" #タグ")).toBe(false);
  });
});

// -- appendTransaction integration tests --

function createHashtagCleanupPlugin(hashtagType: MarkType) {
  return new Plugin({
    key: new PluginKey("hashtagCleanupTest"),
    appendTransaction(transactions, _oldState, newState) {
      if (!transactions.some((tr) => tr.docChanged)) return null;

      const tr = newState.tr;
      let modified = false;

      // Pass 1: Fix invalid marks
      newState.doc.descendants((node, pos) => {
        if (!node.isText) return;
        const mark = node.marks.find((m) => m.type === hashtagType);
        if (!mark) return;

        const text = node.text || "";
        if (isValidHashtagText(text)) return;

        const prefixMatch = text.match(/^#\S+/);
        if (prefixMatch) {
          const validEnd = pos + prefixMatch[0].length;
          const newTag = prefixMatch[0].slice(1);
          tr.removeMark(pos, pos + node.nodeSize, hashtagType);
          tr.addMark(pos, validEnd, hashtagType.create({ tag: newTag }));
        } else {
          tr.removeMark(pos, pos + node.nodeSize, hashtagType);
        }
        modified = true;
      });

      // Pass 2: Merge hashtag mark with adjacent unmarked text
      const doc = modified ? tr.doc : newState.doc;
      doc.descendants((node, pos) => {
        if (!node.isTextblock) return;
        let prevMarkedEnd: number | null = null;
        let prevMarkTag: string | null = null;
        node.forEach((child, offset) => {
          const childPos = pos + 1 + offset;
          const hasMark = child.marks.some((m) => m.type === hashtagType);
          if (hasMark && child.isText && isValidHashtagText(child.text || "")) {
            prevMarkedEnd = childPos + child.nodeSize;
            prevMarkTag = (child.text || "").slice(1);
          } else if (
            prevMarkedEnd !== null &&
            childPos === prevMarkedEnd &&
            child.isText &&
            !hasMark
          ) {
            const extra = child.text || "";
            const contMatch = extra.match(/^\S+/);
            if (contMatch) {
              const extendEnd = childPos + contMatch[0].length;
              const newTag = prevMarkTag + contMatch[0];
              const markStart = prevMarkedEnd - prevMarkTag!.length - 1;
              tr.addMark(markStart, extendEnd, hashtagType.create({ tag: newTag }));
              modified = true;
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
  });
}

/** Apply a doc-changing transaction and return the resulting state */
function applyDoc(plugins: Plugin[], ...lines: Parameters<typeof schema.nodes.scrapboxLine.create>[1][]) {
  const nodes = lines.map((content) =>
    schema.nodes.scrapboxLine.create({ indent: 0 }, content)
  );
  const doc = schema.node("doc", null, nodes);
  const state = EditorState.create({ schema, plugins });
  // replaceWith triggers appendTransaction
  return state.apply(state.tr.replaceWith(0, state.doc.content.size, doc.content));
}

describe("hashtag mark cleanup (appendTransaction)", () => {
  const hashtagType = schema.marks.hashtag;
  const plugin = createHashtagCleanupPlugin(hashtagType);

  it("keeps valid #tag mark", () => {
    const mark = hashtagType.create({ tag: "タグ" });
    const state = applyDoc([plugin], [schema.text("#タグ", [mark])]);

    const textNode = state.doc.firstChild!.firstChild!;
    expect(textNode.text).toBe("#タグ");
    expect(textNode.marks.some((m) => m.type === hashtagType)).toBe(true);
  });

  it("keeps valid #english mark", () => {
    const mark = hashtagType.create({ tag: "hello" });
    const state = applyDoc([plugin], [schema.text("#hello", [mark])]);

    const textNode = state.doc.firstChild!.firstChild!;
    expect(textNode.marks.some((m) => m.type === hashtagType)).toBe(true);
  });

  it("removes hashtag mark from text without # prefix", () => {
    const mark = hashtagType.create({ tag: "タグテスト" });
    const state = applyDoc([plugin], [schema.text("テスト", [mark])]);

    const textNode = state.doc.firstChild!.firstChild!;
    expect(textNode.text).toBe("テスト");
    expect(textNode.marks.some((m) => m.type === hashtagType)).toBe(false);
  });

  it("splits mark on text containing a space: keeps #tag prefix, removes rest", () => {
    const mark = hashtagType.create({ tag: "タグテスト" });
    const state = applyDoc([plugin], [schema.text("#タグ テスト", [mark])]);

    const line = state.doc.firstChild!;
    let tagKept = false;
    let restRemoved = true;
    line.forEach((child) => {
      const hasMark = child.marks.some((m) => m.type === hashtagType);
      if (child.text === "#タグ") {
        tagKept = hasMark;
        const m = child.marks.find((m) => m.type === hashtagType);
        expect(m?.attrs.tag).toBe("タグ");
      }
      if (child.text?.includes("テスト")) {
        if (hasMark) restRemoved = false;
      }
    });
    expect(tagKept).toBe(true);
    expect(restRemoved).toBe(true);
  });

  it("removes hashtag mark from bare #", () => {
    const mark = hashtagType.create({ tag: "" });
    const state = applyDoc([plugin], [schema.text("#", [mark])]);

    const textNode = state.doc.firstChild!.firstChild!;
    expect(textNode.marks.some((m) => m.type === hashtagType)).toBe(false);
  });

  it("does not affect plain text without marks", () => {
    const state = applyDoc([plugin], [schema.text("plain text")]);

    const textNode = state.doc.firstChild!.firstChild!;
    expect(textNode.text).toBe("plain text");
    expect(textNode.marks).toHaveLength(0);
  });

  it("only removes invalid marks, keeps valid ones on same line", () => {
    const validMark = hashtagType.create({ tag: "ok" });
    const invalidMark = hashtagType.create({ tag: "bad" });
    const state = applyDoc([plugin], [
      schema.text("#ok", [validMark]),
      schema.text(" "),
      schema.text("bad", [invalidMark]),
    ]);

    const line = state.doc.firstChild!;
    let foundValid = false;
    let foundInvalid = false;
    line.forEach((child) => {
      const hasMark = child.marks.some((m) => m.type === hashtagType);
      if (child.text === "#ok") foundValid = hasMark;
      if (child.text === "bad") foundInvalid = hasMark;
    });
    expect(foundValid).toBe(true);
    expect(foundInvalid).toBe(false);
  });

  it("simulates inserting space into #タグテスト", () => {
    const mark = hashtagType.create({ tag: "タグテスト" });
    const doc = schema.node("doc", null, [
      schema.nodes.scrapboxLine.create({ indent: 0 }, [
        schema.text("#タグテスト", [mark]),
      ]),
    ]);

    let state = EditorState.create({ doc, schema, plugins: [plugin] });
    state = state.apply(state.tr.insertText(" ", 5));

    state.doc.firstChild!.forEach((child) => {
      if (child.marks.some((m) => m.type === hashtagType)) {
        expect(isValidHashtagText(child.text || "")).toBe(true);
      }
    });
  });

  it("merges hashtag mark with adjacent text after space deletion", () => {
    const mark = hashtagType.create({ tag: "タグ" });
    const state = applyDoc([plugin], [
      schema.text("#タグ", [mark]),
      schema.text("テスト"),
    ]);

    const line = state.doc.firstChild!;
    let foundFullTag = false;
    line.forEach((child) => {
      const hashMark = child.marks.find((m) => m.type === hashtagType);
      if (hashMark && (child.text || "").includes("#タグテスト")) {
        expect(hashMark.attrs.tag).toBe("タグテスト");
        foundFullTag = true;
      }
    });
    expect(foundFullTag).toBe(true);
  });
});

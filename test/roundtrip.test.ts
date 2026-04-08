import { describe, it, expect } from "vitest";
import { parse } from "@/lib/scrapbox/parser";
import { serialize } from "@/lib/scrapbox/serializer";

describe("Roundtrip: parse → serialize", () => {
  const cases = [
    "hello world\n",
    "top\n one\n  two\n",
    "see [ページA] and [ページB]\n",
    "use `console.log` here\n",
    "#タグ text\n",
    "code:hello.js\n console.log('hi')\n return 1\n",
    "first line\ncode:test.py\n print('hello')\nsecond line\n",
    "line with [link] and `code` and #tag\n",
  ];

  for (const input of cases) {
    it(`roundtrips: ${JSON.stringify(input.slice(0, 40))}`, () => {
      const doc = parse(input);
      const output = serialize(doc);
      expect(output).toBe(input);
    });
  }
});

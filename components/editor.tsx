import { useCallback, useEffect, useRef } from "react";
import { Editor } from "@tiptap/core";
import { Text } from "@tiptap/extension-text";
import { Document } from "@tiptap/extension-document";
import { Collaboration } from "@tiptap/extension-collaboration";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { ScrapboxLine } from "@/lib/extensions/scrapbox-line";
import { ScrapboxCodeBlock } from "@/lib/extensions/code-block";
import { WikiLink } from "@/lib/extensions/link-mark";
import { Hashtag } from "@/lib/extensions/hashtag-mark";
import { InlineCode } from "@/lib/extensions/code-mark";
import { IndentKeymap } from "@/lib/extensions/indent-keymap";
import { ActiveLineDecorations } from "@/lib/extensions/active-line-decorations";
import { PROSEMIRROR_FIELD } from "@/lib/constants";

interface EditorProps {
  pageName: string;
}

export function SynkEditor({ pageName }: EditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const editorInstanceRef = useRef<Editor | null>(null);
  const providerRef = useRef<HocuspocusProvider | null>(null);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;

    // In dev, Vite runs on 5173, server on 3000
    const wsPort = location.port === "5173" ? "3000" : location.port;
    const provider = new HocuspocusProvider({
      url: `ws://${location.hostname}:${wsPort}`,
      name: pageName,
    });

    const editor = new Editor({
      element: el,
      extensions: [
        Document.extend({ content: "(scrapboxLine | codeBlock)*" }),
        Text,
        ScrapboxLine,
        ScrapboxCodeBlock,
        WikiLink,
        Hashtag,
        InlineCode,
        IndentKeymap,
        ActiveLineDecorations,
        Collaboration.configure({
          document: provider.document,
          field: PROSEMIRROR_FIELD,
        }),
      ],
    });

    editorInstanceRef.current = editor;
    providerRef.current = provider;

    return () => {
      editor.destroy();
      provider.destroy();
      editorInstanceRef.current = null;
      providerRef.current = null;
    };
  }, [pageName]);

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const editor = editorInstanceRef.current;
      if (!editor) return;
      // Only handle clicks on the container itself, not on content
      const tiptap = editorRef.current?.querySelector(".tiptap");
      if (!tiptap) return;
      const lastChild = tiptap.lastElementChild;
      if (!lastChild) return;
      // If click is below the last content node, focus end
      if (e.clientY > lastChild.getBoundingClientRect().bottom) {
        editor.commands.focus("end");
      }
    },
    [],
  );

  return (
    <div
      ref={editorRef}
      className="flex min-h-[400px] flex-col rounded-md border border-border p-4"
      onClick={handleClick}
    />
  );
}

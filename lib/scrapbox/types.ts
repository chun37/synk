export interface PMNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: PMNode[];
  text?: string;
  marks?: PMMark[];
}

export interface PMMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface BlockLine {
  type: "scrapboxLine";
  indent: number;
  content: string;
}

export interface BlockCode {
  type: "codeBlock";
  filename: string;
  content: string;
  indent: number;
}

export type Block = BlockLine | BlockCode;

import type { JSONContent } from "@tiptap/core";
import { MarkdownManager } from "@tiptap/markdown";

import { documentExtensions } from "./extensions";

let manager: MarkdownManager | undefined;
const markdown = () => (manager ??= new MarkdownManager({ extensions: documentExtensions }));

/** Markdown to document JSON. The result still has to pass `parseContent` before it is stored. */
export function markdownToJson(source: string): JSONContent {
  return markdown().parse(source);
}

/** Document JSON to Markdown. Underline has no Markdown syntax, so it is written as `<u>`. */
export function jsonToMarkdown(doc: JSONContent): string {
  return `${markdown().serialize(doc).trim()}\n`;
}

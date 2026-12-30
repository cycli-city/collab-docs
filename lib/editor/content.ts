import { getSchema, type JSONContent } from "@tiptap/core";
import { Node, type Schema } from "@tiptap/pm/model";

import { documentExtensions, SAFE_LINK_PROTOCOLS } from "./extensions";

/** A whole document as ProseMirror JSON. */
export type DocContent = JSONContent & { type: "doc" };

export const EMPTY_DOC: DocContent = { type: "doc", content: [{ type: "paragraph" }] };

/** Roughly 150 pages of text. Keeps a single save well under the hosting body limit. */
export const MAX_CONTENT_BYTES = 1_000_000;

export class ContentError extends Error {
  override name = "ContentError";
}

let schema: Schema | undefined;
export function documentSchema(): Schema {
  schema ??= getSchema(documentExtensions);
  return schema;
}

/**
 * Turns untrusted JSON into a document, or throws `ContentError`. Unknown nodes and marks,
 * invalid nesting and links to anything but http, https or mailto are all refused, so what is
 * stored is exactly what the editor can show.
 */
export function parseContent(input: unknown): DocContent {
  if (typeof input !== "object" || input === null || (input as JSONContent).type !== "doc") {
    throw new ContentError("Content must be a document.");
  }
  const size = new TextEncoder().encode(JSON.stringify(input)).length;
  if (size > MAX_CONTENT_BYTES) {
    throw new ContentError("This document is too large to save. Split it into smaller documents.");
  }
  let node: Node;
  try {
    node = Node.fromJSON(documentSchema(), input);
    node.check();
  } catch (error) {
    throw new ContentError(`The document's structure is not valid: ${(error as Error).message}`);
  }
  node.descendants((child) => {
    for (const mark of child.marks) {
      if (mark.type.name === "link" && !isSafeHref(mark.attrs.href as unknown)) {
        throw new ContentError("Links must start with http, https or mailto.");
      }
      if (mark.type.name === "comment" && !UUID.test(String(mark.attrs.threadId))) {
        throw new ContentError("A comment anchor is malformed.");
      }
    }
  });
  return node.toJSON() as DocContent;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A copy of the document without one kind of mark, e.g. comment anchors on an import. */
export function withoutMark(doc: JSONContent, markName: string): JSONContent {
  const strip = (node: JSONContent): JSONContent => {
    const marks = node.marks?.filter((mark) => mark.type !== markName);
    return {
      ...node,
      ...(node.marks ? { marks: marks?.length ? marks : undefined } : {}),
      ...(node.content ? { content: node.content.map(strip) } : {}),
    };
  };
  return strip(doc);
}

/** The ids of comment threads anchored in the document, in reading order. */
export function anchoredThreadIds(doc: JSONContent): string[] {
  const ids: string[] = [];
  const walk = (node: JSONContent) => {
    for (const mark of node.marks ?? []) {
      const id = mark.type === "comment" ? (mark.attrs?.threadId as string | undefined) : undefined;
      if (id && !ids.includes(id)) ids.push(id);
    }
    node.content?.forEach(walk);
  };
  walk(doc);
  return ids;
}

export function isSafeHref(href: unknown): boolean {
  if (typeof href !== "string") return false;
  try {
    const { protocol } = new URL(href);
    return (SAFE_LINK_PROTOCOLS as readonly string[]).includes(protocol);
  } catch {
    return false;
  }
}

/** Plain text with one line per block, for excerpts, search and word counts. */
export function extractText(doc: JSONContent): string {
  const lines: string[] = [];
  let line = "";
  const walk = (node: JSONContent) => {
    if (node.type === "text") line += node.text ?? "";
    else if (node.type === "hardBreak") line += " ";
    node.content?.forEach(walk);
    if (node.type === "paragraph" || node.type === "heading" || node.type === "codeBlock") {
      if (line.trim()) lines.push(line.trim());
      line = "";
    }
  };
  walk(doc);
  if (line.trim()) lines.push(line.trim());
  return lines.join("\n");
}

/**
 * The first words of the body text for the document list. Headings are skipped, because
 * "Problem New patients spend…" reads worse than the sentence itself; a document that is only
 * headings falls back to them.
 */
export function excerptOf(doc: JSONContent, length = 180): string {
  const body = { ...doc, content: doc.content?.filter((node) => node.type !== "heading") };
  const lines = (extractText(body) || extractText(doc)).split("\n");
  // List items rarely end in a full stop; a separator keeps them from running together.
  const text = lines
    .map((line, i) => (i === 0 ? "" : /[.!?:;]$/.test(lines[i - 1]!) ? " " : " · ") + line)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= length) return text;
  const cut = text.slice(0, length);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > length * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export function countWords(doc: JSONContent): number {
  const text = extractText(doc).trim();
  return text ? text.split(/\s+/).length : 0;
}

/** A first heading or line, for naming an imported document. */
export function firstLine(doc: JSONContent): string | undefined {
  return extractText(doc).split("\n")[0]?.trim() || undefined;
}

import type { JSONContent } from "@tiptap/core";

import { ContentError, type DocContent, extractText, parseContent } from "@/lib/editor/content";
import { documentExtensions } from "@/lib/editor/extensions";
import { markdownToJson } from "@/lib/editor/markdown";

import { AppError } from "./errors";

/**
 * Turning a file into a new document. Every format goes through the editor's schema at the
 * end, which is also the sanitiser: scripts, styles, images and anything else the editor
 * can't show are dropped rather than stored.
 */

/** Vercel functions accept bodies up to 4.5 MB; this leaves room for the multipart wrapper. */
export const MAX_IMPORT_BYTES = 4 * 1024 * 1024;

export const IMPORT_FORMATS = {
  ".txt": "Plain text",
  ".md": "Markdown",
  ".markdown": "Markdown",
  ".docx": "Word",
} as const;

export type ImportExtension = keyof typeof IMPORT_FORMATS;

/** For the file picker and for messages, e.g. ".txt, .md, .docx". */
export const ACCEPTED_EXTENSIONS = [".txt", ".md", ".docx"] as const;

const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];

export class ImportError extends AppError {
  constructor(message: string, status = 422) {
    super(status, "import_failed", message);
  }
}

export function extensionOf(fileName: string): ImportExtension | undefined {
  const match = /\.[^.]+$/.exec(fileName.toLowerCase());
  const ext = match?.[0];
  return ext && ext in IMPORT_FORMATS ? (ext as ImportExtension) : undefined;
}

/** "Q3 plan.final.docx" -> "Q3 plan.final" */
export function titleFromFileName(fileName: string): string {
  const base = fileName.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "");
  return base.replace(/[\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, 200);
}

export async function convertFile(file: {
  name: string;
  bytes: Uint8Array;
}): Promise<{ title: string; content: DocContent }> {
  const ext = extensionOf(file.name);
  if (!ext) {
    throw new ImportError(
      `Margin can import ${ACCEPTED_EXTENSIONS.join(", ")} files. "${file.name}" isn't one of them.`,
      415,
    );
  }
  if (file.bytes.byteLength === 0) throw new ImportError(`"${file.name}" is empty.`);
  if (file.bytes.byteLength > MAX_IMPORT_BYTES) {
    throw new ImportError(`"${file.name}" is larger than 4 MB. Import a smaller file.`, 413);
  }

  let json: JSONContent;
  if (ext === ".docx") json = await docxToJson(file);
  else {
    const text = decodeText(file);
    json = ext === ".txt" ? textToJson(text) : markdownToJson(text);
  }

  // Checked before the schema, which would otherwise report an empty file as malformed.
  if (!extractText(json).trim()) {
    throw new ImportError(`"${file.name}" has no text to import.`);
  }
  let content: DocContent;
  try {
    content = parseContent(json);
  } catch (error) {
    if (error instanceof ContentError) {
      throw new ImportError(`"${file.name}" couldn't be converted: ${error.message}`);
    }
    throw error;
  }
  return { title: titleFromFileName(file.name), content };
}

function decodeText(file: { name: string; bytes: Uint8Array }): string {
  try {
    // `fatal` refuses invalid UTF-8 instead of filling the document with replacement marks,
    // which is what a binary file renamed to .txt would otherwise produce.
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: false })
      .decode(file.bytes)
      .replace(/\r\n?/g, "\n");
  } catch {
    throw new ImportError(`"${file.name}" isn't a UTF-8 text file. Save it as UTF-8 and try again.`);
  }
}

/** Blank lines separate paragraphs; single line breaks inside a paragraph are kept. */
export function textToJson(text: string): JSONContent {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((block) => block.replace(/^\n+|\n+$/g, ""))
    .filter((block) => block.trim());
  return {
    type: "doc",
    content: paragraphs.map((block) => ({
      type: "paragraph",
      content: block.split("\n").flatMap((line, i): JSONContent[] => {
        const text = line.replace(/\t/g, "    ");
        const parts: JSONContent[] = i > 0 ? [{ type: "hardBreak" }] : [];
        return text ? [...parts, { type: "text", text }] : parts;
      }),
    })),
  };
}

async function docxToJson(file: { name: string; bytes: Uint8Array }): Promise<JSONContent> {
  if (!ZIP_SIGNATURE.every((byte, i) => file.bytes[i] === byte)) {
    throw new ImportError(`"${file.name}" isn't a valid Word document.`);
  }
  const [{ default: mammoth }, { generateJSON }] = await Promise.all([
    import("mammoth"),
    import("@tiptap/html/server"),
  ]);
  let html: string;
  try {
    const result = await mammoth.convertToHtml(
      { buffer: Buffer.from(file.bytes) },
      {
        // Word's underline is formatting, not structure, so mammoth drops it unless asked.
        styleMap: ["u => u"],
        // Images would arrive as data URIs the editor can't show; skip them instead of storing them.
        convertImage: mammoth.images.imgElement(async () => ({ src: "" })),
      },
    );
    html = result.value;
  } catch {
    throw new ImportError(`"${file.name}" couldn't be read. It may be damaged or password-protected.`);
  }
  return generateJSON(html, documentExtensions);
}

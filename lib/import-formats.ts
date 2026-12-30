/** What import accepts, shared by the browser (instant feedback) and the server (the real check). */

/** Vercel functions accept bodies up to 4.5 MB; this leaves room for the multipart wrapper. */
export const MAX_IMPORT_BYTES = 4 * 1024 * 1024;

export const IMPORT_FORMATS = {
  ".txt": "Plain text",
  ".md": "Markdown",
  ".markdown": "Markdown",
  ".docx": "Word",
} as const;

export type ImportExtension = keyof typeof IMPORT_FORMATS;

/** For the file picker and for messages. `.markdown` is accepted too, but not advertised. */
export const ACCEPTED_EXTENSIONS = [".txt", ".md", ".docx"] as const;

export const ACCEPT_ATTRIBUTE = ".txt,.md,.markdown,.docx,text/plain,text/markdown";

export function extensionOf(fileName: string): ImportExtension | undefined {
  const ext = /\.[^.]+$/.exec(fileName.toLowerCase())?.[0];
  return ext && ext in IMPORT_FORMATS ? (ext as ImportExtension) : undefined;
}

/** The browser's quick check, mirroring the server's messages. Null when the file may go. */
export function precheckImport(file: { name: string; size: number }): string | null {
  if (!extensionOf(file.name)) {
    return `Margin can import ${ACCEPTED_EXTENSIONS.join(", ")} files. "${file.name}" isn't one of them.`;
  }
  if (file.size === 0) return `"${file.name}" is empty.`;
  if (file.size > MAX_IMPORT_BYTES) return `"${file.name}" is larger than 4 MB. Import a smaller file.`;
  return null;
}

import { AlignmentType, Document, HeadingLevel, LevelFormat, Packer, Paragraph, TextRun } from "docx";
import { describe, expect, it } from "vitest";

import { countWords, excerptOf, parseContent } from "@/lib/editor/content";
import { jsonToMarkdown, markdownToJson } from "@/lib/editor/markdown";
import { AppError } from "@/lib/server/errors";
import { convertFile, MAX_IMPORT_BYTES, textToJson, titleFromFileName } from "@/lib/server/import";

const encode = (text: string) => new TextEncoder().encode(text);

async function importError(file: { name: string; bytes: Uint8Array }) {
  try {
    await convertFile(file);
  } catch (error) {
    if (error instanceof AppError) return { status: error.status, message: error.message };
    throw error;
  }
  throw new Error("Expected the import to fail");
}

/** Node types in document order, e.g. ["heading", "paragraph", "bulletList"]. */
const blockTypes = (content: { content?: { type?: string }[] }) => content.content?.map((n) => n.type);

describe("Markdown import", () => {
  it("keeps headings, emphasis, underline and both kinds of list", async () => {
    const { title, content } = await convertFile({
      name: "Weekly plan.md",
      bytes: encode("# Plan\n\nShip **bold** and *italic* and <u>underlined</u> work.\n\n- one\n- two\n\n1. first\n2. second\n"),
    });
    expect(title).toBe("Weekly plan");
    expect(blockTypes(content)).toEqual(["heading", "paragraph", "bulletList", "orderedList"]);
    const marks = content.content![1]!.content!.flatMap((n) => n.marks?.map((m) => m.type) ?? []);
    expect(marks).toEqual(["bold", "italic", "underline"]);
  });

  it("keeps raw HTML blocks as visible text, never as markup that could run", async () => {
    const { content } = await convertFile({
      name: "x.md",
      bytes: encode("Safe text\n\n<script>alert('x')</script>\n\n<img src=x onerror=alert(1)>\n"),
    });
    // Nothing the author wrote is lost, and text nodes are rendered as text, so nothing runs.
    expect(content.content).toEqual([
      { type: "paragraph", content: [{ type: "text", text: "Safe text" }] },
      { type: "paragraph", content: [{ type: "text", text: "<script>alert('x')</script>" }] },
      { type: "paragraph", content: [{ type: "text", text: "<img src=x onerror=alert(1)>" }] },
    ]);
  });

  it("refuses a link that would run code when clicked", async () => {
    const result = await importError({ name: "x.md", bytes: encode("[click me](javascript:alert(1))") });
    expect(result.status).toBe(422);
  });
});

describe("plain text import", () => {
  it("makes paragraphs from blank lines and keeps single line breaks", () => {
    expect(textToJson("Line one\nline two\n\n\nNext paragraph\n")).toEqual({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Line one" }, { type: "hardBreak" }, { type: "text", text: "line two" }],
        },
        { type: "paragraph", content: [{ type: "text", text: "Next paragraph" }] },
      ],
    });
  });

  it("handles Windows line endings and a byte-order mark", async () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...encode("A\r\n\r\nB")]);
    const { content } = await convertFile({ name: "notes.txt", bytes });
    expect(excerptOf(content)).toBe("A · B");
  });
});

describe("Word import", () => {
  it("keeps headings, bold, italic, underline and lists", async () => {
    const docx = new Document({
      numbering: {
        config: [
          {
            reference: "bullets",
            levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT }],
          },
        ],
      },
      sections: [
        {
          children: [
            new Paragraph({ text: "Rollout plan", heading: HeadingLevel.HEADING_1 }),
            new Paragraph({
              children: [
                new TextRun({ text: "Bold", bold: true }),
                new TextRun(" and "),
                new TextRun({ text: "italic", italics: true }),
                new TextRun(" and "),
                new TextRun({ text: "underlined", underline: {} }),
              ],
            }),
            new Paragraph({ text: "Clinic one", numbering: { reference: "bullets", level: 0 } }),
            new Paragraph({ text: "Clinic two", numbering: { reference: "bullets", level: 0 } }),
          ],
        },
      ],
    });
    const bytes = new Uint8Array(await Packer.toBuffer(docx));
    const { title, content } = await convertFile({ name: "Rollout.docx", bytes });

    expect(title).toBe("Rollout");
    expect(blockTypes(content)).toEqual(["heading", "paragraph", "bulletList"]);
    const marks = content.content![1]!.content!.flatMap((n) => n.marks?.map((m) => m.type) ?? []);
    expect(marks).toEqual(["bold", "italic", "underline"]);
    expect(countWords(content)).toBe(11);
  });

  it("refuses a file that is named .docx but isn't one", async () => {
    expect(await importError({ name: "fake.docx", bytes: encode("just text") })).toEqual({
      status: 422,
      message: '"fake.docx" isn\'t a valid Word document.',
    });
  });
});

describe("what import refuses", () => {
  it.each([
    [{ name: "photo.png", bytes: encode("x") }, 415, 'Margin can import .txt, .md, .docx files. "photo.png" isn\'t one of them.'],
    [{ name: "empty.md", bytes: new Uint8Array() }, 422, '"empty.md" is empty.'],
    [{ name: "blank.txt", bytes: encode("  \n\n  ") }, 422, '"blank.txt" has no text to import.'],
    [{ name: "binary.txt", bytes: new Uint8Array([0xff, 0xfe, 0x00, 0xd8]) }, 422, '"binary.txt" isn\'t a UTF-8 text file. Save it as UTF-8 and try again.'],
    [{ name: "huge.txt", bytes: new Uint8Array(MAX_IMPORT_BYTES + 1).fill(97) }, 413, '"huge.txt" is larger than 4 MB. Import a smaller file.'],
  ])("%#: %j", async (file, status, message) => {
    expect(await importError(file)).toEqual({ status, message });
  });

  it("names documents from the file, without folders or the extension", () => {
    expect(titleFromFileName("C:\\Users\\a\\Q3 plan.final.docx")).toBe("Q3 plan.final");
    expect(titleFromFileName("notes.md")).toBe("notes");
  });
});

describe("Markdown export", () => {
  it("writes headings, emphasis, underline and lists, and reads back the same document", () => {
    const source = "## Goals\n\nShip **bold** and *italic* and <u>underlined</u> work.\n\n- one\n- two\n\n1. first\n2. second\n";
    const json = parseContent(markdownToJson(source));
    const exported = jsonToMarkdown(json);
    expect(exported).toContain("## Goals");
    expect(exported).toContain("**bold**");
    expect(exported).toContain("*italic*");
    expect(exported).toContain("<u>underlined</u>");
    expect(exported).toMatch(/^- one$/m);
    expect(exported).toMatch(/^1\. first$/m);
    expect(parseContent(markdownToJson(exported))).toEqual(json);
  });
});

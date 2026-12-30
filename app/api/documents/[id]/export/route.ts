import { jsonToMarkdown } from "@/lib/editor/markdown";
import { getDocument } from "@/lib/server/documents";
import { badRequest } from "@/lib/server/errors";
import { api } from "@/lib/server/http";

/** Downloads the document as Markdown. PDF is the browser's own print dialog, from the editor. */
export const GET = api<{ id: string }>(async ({ request, db, user, params }) => {
  const format = new URL(request.url).searchParams.get("format") ?? "md";
  if (format !== "md") throw badRequest("Margin exports Markdown (format=md).");
  const document = await getDocument(db, user.id, params.id);
  const body = `# ${document.title}\n\n${jsonToMarkdown(document.content)}`;
  return new Response(body, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": contentDisposition(`${document.title}.md`),
    },
  });
});

/** An ASCII fallback plus the exact name in UTF-8, so any title downloads under its own name. */
function contentDisposition(fileName: string): string {
  const cleaned = fileName.replace(/[\u0000-\u001f\\/:*?"<>|]/g, "-");
  const ascii = cleaned.replace(/[^\x20-\x7e]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(cleaned)}`;
}

import { createDocument } from "@/lib/server/documents";
import { badRequest } from "@/lib/server/errors";
import { api, json } from "@/lib/server/http";
import { convertFile, ImportError, MAX_IMPORT_BYTES } from "@/lib/server/import";

/** Turns an uploaded .txt, .md or .docx file into a new document owned by the uploader. */
export const POST = api(async ({ request, db, user }) => {
  // Refuse an oversized upload before reading it into memory.
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_IMPORT_BYTES + 64 * 1024) {
    throw new ImportError("This file is larger than 4 MB. Import a smaller file.", 413);
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw badRequest("Send the file as multipart/form-data, in a field named \"file\".");
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw badRequest("Choose a file to import.");

  const { title, content } = await convertFile({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
  const created = await createDocument(db, user.id, { title, content, importedFrom: file.name });
  return json(created, 201);
});

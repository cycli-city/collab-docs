import type { Metadata } from "next";
import Link from "next/link";

import { Wordmark } from "@/components/brand";
import { DocumentEditor } from "@/components/editor/document-editor";
import { buttonClass } from "@/components/ui/button";
import { getDb } from "@/lib/db/client";
import { assistantEnabled } from "@/lib/server/assistant";
import { getDocument } from "@/lib/server/documents";
import { AppError } from "@/lib/server/errors";
import { requireUser } from "@/lib/server/session";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> };

async function load(id: string) {
  const user = await requireUser();
  try {
    return await getDocument(await getDb(), user.id, id);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) return null;
    throw error;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const doc = await load((await params).id);
  return { title: doc?.title ?? "Not available" };
}

export default async function DocumentPage({ params, searchParams }: Props) {
  const [{ id }, { new: isNew }] = await Promise.all([params, searchParams]);
  const doc = await load(id);
  if (!doc) return <NoAccess />;
  // Keyed by id so moving between documents starts a fresh editor and autosave.
  return <DocumentEditor key={doc.id} initial={doc} isNew={isNew === "1"} assistant={assistantEnabled()} />;
}

/** Same page for "doesn't exist" and "not shared with you": a link reveals nothing either way. */
function NoAccess() {
  return (
    <main id="main" className="shell flex min-h-dvh flex-col">
      <div className="py-4">
        <Link href="/" aria-label="Margin, all documents" className="inline-block rounded-md">
          <Wordmark />
        </Link>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center pb-24 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">You can&apos;t open this document</h1>
        <p className="mt-2 max-w-md text-ink-2">
          It doesn&apos;t exist, or it hasn&apos;t been shared with you. If someone sent you this link, ask them to share
          the document with the email you signed in with.
        </p>
        <Link href="/" className={buttonClass("primary", "md", "mt-6")}>
          Back to your documents
        </Link>
      </div>
    </main>
  );
}

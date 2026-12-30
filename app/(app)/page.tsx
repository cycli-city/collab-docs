import Link from "next/link";

import { Wordmark } from "@/components/brand";
import { DocumentLibrary } from "@/components/home/document-library";
import { UserMenu } from "@/components/user-menu";
import { getDb } from "@/lib/db/client";
import { listDocuments } from "@/lib/server/documents";
import { requireUser } from "@/lib/server/session";

export default async function HomePage() {
  const user = await requireUser();
  const { owned, shared } = await listDocuments(await getDb(), user.id);
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-paper/85 backdrop-blur-md">
        <div className="shell flex h-14 items-center justify-between gap-4">
          <Link href="/" aria-label="Margin, all documents" className="rounded-md">
            <Wordmark />
          </Link>
          <UserMenu />
        </div>
      </header>
      <main id="main" className="shell pt-8 pb-24 sm:pt-12">
        <DocumentLibrary owned={owned} shared={shared} />
      </main>
    </>
  );
}

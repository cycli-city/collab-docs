import Link from "next/link";

import { Wordmark } from "@/components/brand";
import { DocumentLibrary } from "@/components/home/document-library";
import { AppearanceMenu } from "@/components/theme";
import { UserMenu } from "@/components/user-menu";
import { getDb } from "@/lib/db/client";
import { listDocuments } from "@/lib/server/documents";
import { requireUser } from "@/lib/server/session";

export default async function HomePage() {
  const user = await requireUser();
  const { owned, shared } = await listDocuments(await getDb(), user.id);
  return (
    <>
      <header className="glass sticky top-0 z-30 border-b border-line">
        <div className="shell flex h-14 items-center justify-between gap-4">
          <Link href="/" aria-label="Margin, all documents" className="rounded-md">
            <Wordmark />
          </Link>
          <div className="flex items-center gap-1">
            <AppearanceMenu />
            <UserMenu />
          </div>
        </div>
      </header>
      <main id="main" className="aurora shell pt-8 pb-36 sm:pt-12">
        <DocumentLibrary owned={owned} shared={shared} />
      </main>
    </>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { api, ApiError, redirectToSignIn } from "@/lib/client/api";
import { precheckImport } from "@/lib/import-formats";

/** Uploads one file as a new document and opens it. Shared by the dialog and page-wide drop. */
export function useImport() {
  const router = useRouter();
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const importFile = useCallback(
    async (file: File): Promise<boolean> => {
      setError(null);
      const problem = precheckImport(file);
      if (problem) {
        setError(problem);
        return false;
      }
      setUploading(file.name);
      try {
        const body = new FormData();
        body.set("file", file);
        const { id } = await api<{ id: string }>("/api/imports", { body });
        toast.success(`Imported ${file.name}`);
        router.push(`/d/${id}`);
        return true;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) redirectToSignIn();
        setError(e instanceof ApiError ? e.message : "The import failed. Try again.");
        setUploading(null);
        return false;
      }
    },
    [router],
  );

  return { importFile, uploading, error, clearError: () => setError(null) };
}

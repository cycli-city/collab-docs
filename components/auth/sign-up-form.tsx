"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/client/api";

import { Field, FormError, StrengthMeter } from "./field";

export function SignUpForm() {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  const update = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await api("/api/auth/sign-up", { json: form });
      router.replace("/");
      router.refresh();
    } catch (e) {
      setBusy(false);
      if (e instanceof ApiError) {
        setFields(e.fields);
        if (Object.keys(e.fields).length === 0) setError(e.message);
      } else setError("Something went wrong. Try again.");
    }
  }

  return (
    <div>
      <h1 className="text-3xl font-extrabold tracking-[-0.03em]">Create an account</h1>
      <p className="mt-1.5 text-ink-2">
        Already have one?{" "}
        <Link href="/sign-in" className="font-medium text-accent-ink underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
      <form onSubmit={submit} noValidate className="mt-8 space-y-4">
        <FormError message={error} />
        <Field label="Name" name="name" autoComplete="name" required value={form.name} onChange={update("name")} error={fields.name} />
        <Field
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          required
          value={form.email}
          onChange={update("email")}
          error={fields.email}
          hint="People share documents with you using this address."
        />
        <Field
          label="Password"
          type="password"
          name="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={form.password}
          onChange={update("password")}
          error={fields.password}
          hint="At least 8 characters."
        >
          <StrengthMeter password={form.password} />
        </Field>
        <Button type="submit" variant="primary" className="h-10 w-full" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Create account
        </Button>
      </form>
    </div>
  );
}

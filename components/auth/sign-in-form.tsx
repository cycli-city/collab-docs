"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import { Avatar } from "@/components/people";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/client/api";
import { safeNext } from "@/lib/safe-next";

import { Field, FormError } from "./field";

export type DemoAccount = {
  id: string;
  name: string;
  email: string;
  summary: string;
};

export function SignInForm({
  next,
  expired,
  demo,
}: {
  next?: string;
  expired: boolean;
  demo: { password: string; accounts: DemoAccount[] } | null;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  async function signIn(
    credentials: { email: string; password: string },
    who: string,
  ) {
    setBusy(who);
    setError(null);
    setFields({});
    try {
      await api("/api/auth/sign-in", { json: credentials });
      router.replace(safeNext(next));
      router.refresh();
    } catch (e) {
      setBusy(null);
      if (e instanceof ApiError) {
        setFields(e.fields);
        if (Object.keys(e.fields).length === 0) setError(e.message);
      } else setError("Something went wrong. Try again.");
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void signIn({ email, password }, "form");
  }

  return (
    <div>
      <h1 className="text-3xl font-extrabold tracking-[-0.03em]">Sign in</h1>
      <p className="mt-1.5 text-ink-2">
        New here?{" "}
        <Link
          href="/sign-up"
          className="font-medium text-accent-ink underline-offset-4 hover:underline"
        >
          Create an account
        </Link>
      </p>

      <div className="mt-7 grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-0">
        {demo ? (
          <section aria-labelledby="demo-heading" className="md:pr-9">
            <h2 id="demo-heading" className="text-sm font-medium">
              Try it with a demo account
            </h2>
            <p className="mt-1 text-[13px] text-ink-3">
              Sign in as one person, share a document, then switch to another to
              see it from their side.
            </p>
            <ul className="mt-3 space-y-2">
              {demo.accounts.map((account) => (
                <li key={account.email}>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() =>
                      void signIn(
                        { email: account.email, password: demo.password },
                        account.email,
                      )
                    }
                    className="group flex w-full items-center gap-3 rounded-lg border border-line bg-panel px-3 py-2.5 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-accent hover:glow disabled:opacity-60"
                  >
                    <Avatar id={account.id} name={account.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">
                        Continue as {account.name}
                      </span>
                      <span className="block truncate text-[13px] text-ink-3">
                        {account.summary}
                      </span>
                    </span>
                    {busy === account.email ? (
                      <Loader2
                        aria-label="Signing in"
                        className="size-4 animate-spin text-ink-3"
                      />
                    ) : (
                      <ArrowRight
                        aria-hidden
                        className="size-4 text-ink-3 transition-transform group-hover:translate-x-0.5"
                      />
                    )}
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-8 flex items-center gap-3 text-[13px] text-ink-3 md:hidden">
              <span className="h-px flex-1 bg-line" />
              or sign in with email
              <span className="h-px flex-1 bg-line" />
            </div>
          </section>
        ) : null}

        <form
          onSubmit={submit}
          noValidate
          className={
            demo
              ? "space-y-4 md:border-l md:border-line md:pl-9"
              : "space-y-4 md:col-span-2"
          }
        >
          {demo ? (
            <p className="hidden text-sm font-medium md:block">
              Or sign in with email
            </p>
          ) : null}
          {expired ? (
            <p
              role="status"
              className="rounded-lg bg-sunk px-3 py-2.5 text-sm text-ink-2"
            >
              Your session ended. Sign in again to pick up where you left off.
            </p>
          ) : null}
          <FormError message={error} />
          <Field
            label="Email"
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fields.email}
          />
          <Field
            label="Password"
            type="password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fields.password}
            hint={demo ? `Demo accounts use “${demo.password}”.` : undefined}
          />
          <Button
            type="submit"
            variant="primary"
            className="h-10 w-full"
            disabled={busy !== null}
          >
            {busy === "form" ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : null}
            Sign in
          </Button>
        </form>
      </div>
    </div>
  );
}

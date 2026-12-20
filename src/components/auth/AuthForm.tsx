"use client";

import { useState, type FormEvent, type InputHTMLAttributes } from "react";
import Link from "next/link";
import { Button, Card } from "@/components/ui";
import { disablePush } from "@/lib/push-client";
import { supabaseBrowser } from "@/lib/supabase/browser";

/** The invitation path we were sent here from, if any. Never an arbitrary URL. */
function invitePath() {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && /^\/invite\/[\w-]+$/.test(next) ? next : null;
}

async function joinWithToken(token: string): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch("/api/invitations/accept", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
  return res.json();
}

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const signingUp = mode === "sign-up";
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email")).trim();
    const password = String(form.get("password"));
    const next = invitePath();
    try {
      const supabase = supabaseBrowser();
      if (signingUp) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { name: String(form.get("name")).trim() },
            // Where the confirmation link in the email lands (must be allowed in Supabase: Auth > URL Configuration).
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next ?? "/")}`,
          },
        });
        if (error) return fail(error.message);
        if (!data.session) {
          // Email confirmation is on: the account is usable once the link in the email is opened.
          setSent(email);
          setBusy(false);
          return;
        }
        // Registering from an invitation joins straight away. If that fails, the invite page shows why on retry.
        if (next) {
          const joined = await joinWithToken(next.split("/")[2]).catch(() => ({ ok: false }));
          window.location.assign(joined.ok ? "/" : next);
          return;
        }
        window.location.assign("/");
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return fail(error.message);
      // Full navigation so the server layouts see the new session cookie.
      window.location.assign(next ?? "/");
    } catch {
      fail("Couldn't reach the server. Check your connection and try again.");
    }
  }

  function fail(message: string) {
    setError(message);
    setBusy(false);
  }

  if (sent) {
    return (
      <Card className="space-y-2 p-6">
        <h1 className="text-lg font-semibold">Check your email</h1>
        <p className="text-sm text-ink-2">We sent a confirmation link to <b>{sent}</b>. Open it to finish creating your account.</p>
      </Card>
    );
  }

  return (
    <Card className="p-6">
      <h1 className="text-xl font-semibold tracking-tight">{signingUp ? "Create your account" : "Welcome back"}</h1>
      <p className="mb-5 mt-1 text-sm text-ink-2">{signingUp ? "Set up your church or join one you were invited to." : "Sign in to your church workspace."}</p>
      {/* method="post" keeps the password out of the URL if the form submits before hydration */}
      <form method="post" onSubmit={submit} className="space-y-3">
        {signingUp && <Field label="Full name" name="name" autoComplete="name" required />}
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field
          label={signingUp ? "Password (at least 8 characters)" : "Password"}
          name="password"
          type="password"
          autoComplete={signingUp ? "new-password" : "current-password"}
          minLength={signingUp ? 8 : undefined}
          required
        />
        {!signingUp && <p className="text-right text-sm"><Link href="/forgot-password" className="font-medium text-primary hover:underline">Forgot password?</Link></p>}
        {error && <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger">{error}</p>}
        <Button type="submit" variant="primary" className="w-full" loading={busy}>
          {signingUp ? "Create account" : "Sign in"}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm text-ink-3">
        {signingUp ? "Already have an account? " : "New here? "}
        <Link
          href={signingUp ? "/sign-in" : "/sign-up"}
          onClick={(e) => {
            // Keep the invitation when switching between the two forms.
            const next = invitePath();
            if (!next) return;
            e.preventDefault();
            window.location.assign(`${signingUp ? "/sign-in" : "/sign-up"}?next=${encodeURIComponent(next)}`);
          }}
          className="font-medium text-primary hover:underline">
          {signingUp ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </Card>
  );
}

export function Field({ label, ...input }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block text-sm font-medium text-ink-2">
      {label}
      <input {...input} className="mt-1 h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink" />
    </label>
  );
}

export function CreateOrganizationForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const name = String(new FormData(e.currentTarget).get("name")).trim();
    try {
      const res = await fetch("/api/organizations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) });
      const json = await res.json();
      if (json.ok) {
        window.location.assign("/organization");
        return;
      }
      setError(json.error);
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <form method="post" onSubmit={submit} className="space-y-3">
      <Field label="Church name" name="name" maxLength={100} placeholder="e.g. Grace Chapel" required />
      {error && <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger">{error}</p>}
      <Button type="submit" variant="primary" className="w-full" loading={busy}>
        Create church
      </Button>
    </form>
  );
}

export function AcceptInvitation({ token }: { token: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function accept() {
    setError(null);
    setBusy(true);
    try {
      const json = await joinWithToken(token);
      if (json.ok) {
        window.location.assign("/");
        return;
      }
      setError(json.error ?? "Something went wrong. Please try again.");
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <>
      {error && <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger">{error}</p>}
      <Button variant="primary" className="w-full" onClick={accept} loading={busy}>
        Accept invitation
      </Button>
    </>
  );
}

/** Stops pushes to this device, ends the Supabase session and returns to sign-in. */
export async function signOut() {
  // Best effort: stop pushes to this device before the session ends.
  await disablePush().catch(() => {});
  await supabaseBrowser().auth.signOut();
  window.location.assign("/sign-in");
}

export function SignedInAs({ name, email }: { name: string; email: string }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2 px-1">
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{name}</span>
        <span className="block truncate text-xs text-ink-3">{email}</span>
      </span>
      <button onClick={() => void signOut()} className="shrink-0 text-xs font-medium text-primary hover:underline">Sign out</button>
    </div>
  );
}

export function ForgotPasswordForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const email = String(new FormData(e.currentTarget).get("email")).trim();
    try {
      const { error } = await supabaseBrowser().auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });
      if (error) setError(error.message);
      else setSent(true);
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    }
    setBusy(false);
  }

  if (sent) return <p className="text-sm text-ink-2">If an account exists for that address, a reset link is on its way. Check your email.</p>;
  return (
    <form method="post" onSubmit={submit} className="space-y-3">
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      {error && <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger">{error}</p>}
      <Button type="submit" variant="primary" className="w-full" loading={busy}>Send reset link</Button>
    </form>
  );
}

export function ResetPasswordForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const password = String(new FormData(e.currentTarget).get("password"));
    try {
      const { error } = await supabaseBrowser().auth.updateUser({ password });
      if (!error) {
        window.location.assign("/");
        return;
      }
      setError(error.message);
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <form method="post" onSubmit={submit} className="space-y-3">
      <Field label="New password (at least 8 characters)" name="password" type="password" autoComplete="new-password" minLength={8} required />
      {error && <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger">{error}</p>}
      <Button type="submit" variant="primary" className="w-full" loading={busy}>Save new password</Button>
    </form>
  );
}

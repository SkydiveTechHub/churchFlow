import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { AppShell } from "@/components/shell/AppShell";
import { StoreProvider } from "@/lib/store";
import { previewSnapshot } from "@/lib/fixtures";
import { getSession } from "@/lib/session";
import { loadSnapshot } from "@/server/snapshot";
import { getViewer } from "@/server/viewer";
import type { Role } from "@/lib/types";

/** Design preview with sample data: only with UI_PREVIEW=1 and never in production. */
const PREVIEW = process.env.UI_PREVIEW === "1" && process.env.NODE_ENV !== "production";

/** The pooler occasionally cancels the first query on a cold connection (57014). A second try on a warm one succeeds. */
async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      const code = (e as { cause?: { code?: string }; code?: string }).cause?.code ?? (e as { code?: string }).code;
      const transient = code === "57014" || code === "ETIMEDOUT" || code === "ECONNRESET" || code === "CONNECTION_CLOSED" || code === "CONNECT_TIMEOUT";
      if (!transient || i >= attempts) throw e;
    }
  }
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (PREVIEW) {
    const role = ((await cookies()).get("preview-role")?.value ?? "admin") as Role;
    const snapshot = previewSnapshot(role);
    const me = snapshot.users.find((u) => u.id === snapshot.meId)!;
    return (
      <StoreProvider snapshot={snapshot}>
        <AppShell account={{ name: me.name, email: me.email }}>{children}</AppShell>
      </StoreProvider>
    );
  }
  const session = await getSession();
  if (!session) redirect("/sign-in");
  let viewer: Awaited<ReturnType<typeof getViewer>>;
  let snapshot: Awaited<ReturnType<typeof loadSnapshot>> | undefined;
  try {
    ({ viewer, snapshot } = await withRetry(async () => {
      const v = await getViewer();
      return { viewer: v, snapshot: v.units.length ? await loadSnapshot(v) : undefined };
    }));
  } catch (e) {
    // Next hides server errors in production. Show a safe summary so a bad deployment can be diagnosed on screen.
    console.error("[app layout] failed to load", e);
    const err = e as { code?: string; cause?: { code?: string; message?: string }; message?: string };
    return <LoadFailed code={err.cause?.code ?? err.code} reason={(err.cause?.message ?? err.message ?? "").slice(0, 200)} />;
  }
  if (!snapshot) redirect("/onboarding");

  return (
    <StoreProvider snapshot={snapshot}>
      <AppShell account={{ name: viewer.name, email: viewer.email }}>{children}</AppShell>
    </StoreProvider>
  );
}

function LoadFailed({ code, reason }: { code?: string; reason: string }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <h1 className="text-xl font-semibold">We couldn&apos;t load your church</h1>
      <p className="mt-2 text-sm text-ink-2">Something went wrong reaching the database. Refresh in a moment. If it keeps happening, send this to support:</p>
      <pre className="mt-4 overflow-x-auto rounded-lg border border-line bg-surface-2 p-3 text-xs text-ink-2">{[code && `code: ${code}`, reason && `reason: ${reason}`].filter(Boolean).join("\n")}</pre>
      <a href="" className="mt-4 inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-white">Try again</a>
    </main>
  );
}

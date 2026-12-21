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
  const viewer = await getViewer();
  if (!viewer.units.length) redirect("/onboarding");
  const snapshot = await loadSnapshot(viewer);

  return (
    <StoreProvider snapshot={snapshot}>
      <AppShell account={{ name: session.user.name, email: session.user.email }}>{children}</AppShell>
    </StoreProvider>
  );
}

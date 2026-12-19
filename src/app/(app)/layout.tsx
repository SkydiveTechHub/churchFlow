import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/AppShell";
import { StoreProvider } from "@/lib/store";
import { getSession } from "@/lib/session";
import { loadSnapshot } from "@/server/snapshot";
import { getViewer } from "@/server/viewer";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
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

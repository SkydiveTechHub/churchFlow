import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CreateOrganizationForm, SignedInAs } from "@/components/auth/AuthForm";
import { Card } from "@/components/ui";
import { getSession } from "@/lib/session";
import { getViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Get started" };

export default async function OnboardingPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if ((await getViewer()).units.length) redirect("/");

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm space-y-4">
        <p className="text-center font-display text-2xl font-semibold tracking-tight">ChurchFlow</p>
        <Card className="p-6">
          <h1 className="mb-1 text-lg font-semibold">Set up your church</h1>
          <p className="mb-4 text-sm text-ink-2">You&apos;ll be its administrator. Add departments and invite your people next.</p>
          <CreateOrganizationForm />
        </Card>
        <Card className="p-5">
          <h2 className="mb-1 text-sm font-semibold">Joining an existing church?</h2>
          <p className="text-sm text-ink-2">Ask your church administrator for an invitation link and open it while signed in as <b>{session.user.email}</b>.</p>
        </Card>
        <SignedInAs name={session.user.name} email={session.user.email} />
      </div>
    </main>
  );
}

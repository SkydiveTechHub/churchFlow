import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CreateOrganizationForm, SignedInAs } from "@/components/auth/AuthForm";
import { Card } from "@/components/ui";
import { getSession } from "@/lib/session";
import { isChurchAdminEmail } from "@/server/church-admin";
import { getViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Get started" };

export default async function OnboardingPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if ((await getViewer()).units.length) redirect("/");
  const canCreate = isChurchAdminEmail(session.user.email);

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm space-y-4">
        <p className="text-center font-display text-2xl font-semibold tracking-tight">ChurchFlow</p>
        <Card className="p-6">
          {canCreate ? (
            <>
              <h1 className="mb-1 text-lg font-semibold">Create your organization</h1>
              <p className="mb-4 text-sm text-ink-2">You&apos;ll be its administrator. Departments come next.</p>
              <CreateOrganizationForm />
            </>
          ) : (
            <>
              <h1 className="mb-1 text-lg font-semibold">You need an invitation</h1>
              <p className="text-sm text-ink-2">Ask your church administrator to invite <b>{session.user.email}</b>, then open the link they send you.</p>
            </>
          )}
        </Card>
        <SignedInAs name={session.user.name} email={session.user.email} />
      </div>
    </main>
  );
}

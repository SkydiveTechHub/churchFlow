import type { Metadata } from "next";
import Link from "next/link";
import { AcceptInvitation, SignedInAs } from "@/components/auth/AuthForm";
import { AuthShell } from "@/components/brand/AuthShell";
import { Card, LinkButton } from "@/components/ui";
import { ROLE_LABEL } from "@/lib/types";
import { getSession } from "@/lib/session";
import { findInvitation } from "@/server/org";

export const metadata: Metadata = { title: "Invitation", referrer: "no-referrer" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [session, invite] = await Promise.all([getSession(), findInvitation(token)]);
  const next = encodeURIComponent(`/invite/${token}`);

  return (
    <AuthShell>
        <Card className="space-y-3 p-6">
          {!invite ? (
            <>
              <h1 className="text-lg font-semibold">Invitation not available</h1>
              <p className="text-sm text-ink-2">It has expired or was already used. Ask your administrator for a new link.</p>
              <Link href="/" className="text-sm font-medium text-primary hover:underline">Go to KYNETX</Link>
            </>
          ) : (
            <>
              <h1 className="text-lg font-semibold">Join {invite.unitName}</h1>
              <p className="text-sm text-ink-2">
                {invite.email ? <>Invitation for <b>{invite.email}</b></> : "You've been invited to join"} as {ROLE_LABEL[invite.role]}.
              </p>
              {session ? (
                <AcceptInvitation token={token} />
              ) : (
                <div className="flex flex-col gap-2">
                  <LinkButton href={`/sign-up?next=${next}`} variant="primary">Create account</LinkButton>
                  <LinkButton href={`/sign-in?next=${next}`}>I already have an account</LinkButton>
                </div>
              )}
            </>
          )}
        </Card>
        {session && <SignedInAs name={session.user.name} email={session.user.email} />}
    </AuthShell>
  );
}

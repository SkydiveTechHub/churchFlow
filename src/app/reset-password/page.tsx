import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ResetPasswordForm } from "@/components/auth/AuthForm";
import { AuthShell } from "@/components/brand/AuthShell";
import { Card } from "@/components/ui";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "New password" };

/** Reached from the reset email: the link signs the person in, then they choose a new password. */
export default async function ResetPasswordPage() {
  if (!(await getSession())) redirect("/sign-in?error=link");
  return (
    <AuthShell>
        <Card className="p-6">
          <h1 className="mb-4 text-lg font-semibold">Choose a new password</h1>
          <ResetPasswordForm />
        </Card>
    </AuthShell>
  );
}

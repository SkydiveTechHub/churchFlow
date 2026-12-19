import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ResetPasswordForm } from "@/components/auth/AuthForm";
import { Card } from "@/components/ui";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "New password" };

/** Reached from the reset email: the link signs the person in, then they choose a new password. */
export default async function ResetPasswordPage() {
  if (!(await getSession())) redirect("/sign-in?error=link");
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <p className="mb-6 text-center font-display text-2xl font-semibold tracking-tight">ChurchFlow</p>
        <Card className="p-6">
          <h1 className="mb-4 text-lg font-semibold">Choose a new password</h1>
          <ResetPasswordForm />
        </Card>
      </div>
    </main>
  );
}

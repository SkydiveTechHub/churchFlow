import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "@/components/auth/AuthForm";
import { Card } from "@/components/ui";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <Card className="p-6">
      <h1 className="mb-1 text-lg font-semibold">Reset your password</h1>
      <p className="mb-4 text-sm text-ink-2">Enter your email and we&apos;ll send you a link.</p>
      <ForgotPasswordForm />
      <p className="mt-4 text-center text-sm text-ink-3"><Link href="/sign-in" className="font-medium text-primary hover:underline">Back to sign in</Link></p>
    </Card>
  );
}

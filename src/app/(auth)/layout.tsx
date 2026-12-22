import { redirect } from "next/navigation";
import { AuthShell } from "@/components/brand/AuthShell";
import { getSession } from "@/lib/session";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getSession()) redirect("/");

  return <AuthShell>{children}</AuthShell>;
}

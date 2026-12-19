import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CheckCircle2, GitBranch, Network, Bell } from "lucide-react";
import { LinkButton } from "@/components/ui";
import { getSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "ChurchFlow: one church, many departments, one coordinated workflow",
  description: "Assign work, track progress and keep every department of your church moving together.",
};

const FEATURES = [
  { icon: Network, title: "Your whole church, organized", body: "Departments, teams and sub-teams, each with its own leaders and members." },
  { icon: CheckCircle2, title: "Clear ownership", body: "Assign tasks to people or teams, ask for evidence, review and approve." },
  { icon: GitBranch, title: "Reusable workflows", body: "Turn what works into templates so every service and program starts ready." },
  { icon: Bell, title: "Everyone in the loop", body: "Notifications and push alerts for assignments, reviews and blockers." },
];

export default async function WelcomePage() {
  if (await getSession()) redirect("/");
  return (
    <main className="min-h-screen">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5">
        <span className="font-display text-xl font-semibold tracking-tight">ChurchFlow</span>
        <LinkButton href="/sign-in" variant="ghost">Sign in</LinkButton>
      </header>
      <section className="mx-auto max-w-5xl px-5 pb-12 pt-12 text-center sm:pt-20">
        <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">One church. Many departments.<br />One coordinated workflow.</h1>
        <p className="mx-auto mt-5 max-w-xl text-lg text-ink-2">ChurchFlow helps your leaders assign work, follow progress and keep every team moving together.</p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <LinkButton href="/sign-up" variant="primary" size="lg">Set up your church</LinkButton>
          <LinkButton href="/sign-in" size="lg">Sign in</LinkButton>
        </div>
        <p className="mt-3 text-sm text-ink-3">Invited by your church? Open your invitation link.</p>
      </section>
      <section className="mx-auto grid max-w-5xl gap-4 px-5 pb-20 sm:grid-cols-2">
        {FEATURES.map(({ icon: Icon, title, body }) => (
          <div key={title} className="rounded-2xl border border-line bg-surface p-5 shadow-card">
            <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-primary"><Icon size={20} /></span>
            <h2 className="font-semibold">{title}</h2>
            <p className="mt-1 text-sm text-ink-2">{body}</p>
          </div>
        ))}
      </section>
    </main>
  );
}

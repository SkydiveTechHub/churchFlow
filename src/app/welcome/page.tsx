import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Bell, CheckCircle2, GitBranch, LayoutTemplate, Network, SearchCheck } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { LinkButton } from "@/components/ui";
import { getSession } from "@/lib/session";

export const metadata: Metadata = {
  title: { absolute: "KYNETX: one church, many departments, one coordinated workflow" },
  description: "Assign work, track progress and keep every department of your church moving together.",
};

const FEATURES = [
  { icon: Network, title: "Your whole church, organized", body: "Departments, teams and sub-teams, each with its own leaders and members." },
  { icon: CheckCircle2, title: "Clear ownership", body: "Assign tasks to people or teams, with deadlines and checklists." },
  { icon: SearchCheck, title: "Review before done", body: "Ask for evidence, then approve the work or send it back." },
  { icon: GitBranch, title: "Connected workflows", body: "See which department is waiting on another, and what is running late." },
  { icon: LayoutTemplate, title: "Reusable templates", body: "Plan a service once, then start the next one with every task in place." },
  { icon: Bell, title: "Everyone in the loop", body: "Notifications and push alerts for assignments, reviews and blockers." },
];

/** An illustration of a connected workflow, drawn in HTML. */
const SAMPLE = [
  { dept: "Choir", task: "Send song lyrics", state: "Delivered", tone: "bg-ok-50 text-ok" },
  { dept: "Projection", task: "Build the slides", state: "In progress", tone: "bg-info-50 text-info" },
  { dept: "Media", task: "Test the livestream", state: "Waiting", tone: "bg-warn-50 text-warn" },
];

export default async function WelcomePage() {
  if (await getSession()) redirect("/");
  return (
    <main className="min-h-screen bg-surface">
      <div className="brand-panel text-white">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
          <Logo size={32} inverse />
          <LinkButton href="/sign-in" variant="ghost" className="!text-white hover:!bg-white/10">Sign in</LinkButton>
        </header>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:pt-16">
          <div>
            <h1 className="font-brand text-4xl font-semibold leading-[1.12] tracking-tight sm:text-5xl">One church. Many departments. One coordinated workflow.</h1>
            <p className="mt-5 max-w-xl text-lg text-white/75">KYNETX helps your leaders assign work, follow progress and keep every team moving together.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <LinkButton href="/sign-up" variant="primary" size="lg">Set up your church</LinkButton>
              <LinkButton href="/sign-in" size="lg" className="!border-white/25 !bg-white/5 !text-white hover:!bg-white/10">Sign in</LinkButton>
            </div>
            <p className="mt-4 text-sm text-white/55">Invited by your church? Open your invitation link.</p>
          </div>
          <figure className="rounded-2xl border border-white/10 bg-white/[0.06] p-3 shadow-pop" aria-label="Example: a Sunday service workflow across three departments">
            <div className="rounded-xl bg-surface p-4 text-ink">
              <p className="text-sm font-semibold">Sunday service</p>
              <p className="text-xs text-ink-3">Example workflow</p>
              <ol className="mt-4 space-y-2.5">
                {SAMPLE.map((s) => (
                  <li key={s.dept} className="flex items-center gap-3 rounded-xl border border-line px-3 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold uppercase tracking-wider text-ink-3">{s.dept}</span>
                      <span className="block truncate text-sm font-medium">{s.task}</span>
                    </span>
                    <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${s.tone}`}>{s.state}</span>
                  </li>
                ))}
              </ol>
            </div>
          </figure>
        </section>
      </div>
      <section className="mx-auto max-w-6xl px-5 py-16">
        <h2 className="font-brand text-2xl font-semibold tracking-tight sm:text-3xl">Everything your teams need to serve well</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="lift rounded-2xl border border-line bg-surface p-6 shadow-card">
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-primary-50 text-primary"><Icon size={21} /></span>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm text-ink-2">{body}</p>
            </div>
          ))}
        </div>
      </section>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 py-6 text-sm text-ink-3 sm:flex-row">
          <Logo size={24} />
          <p>One church. Many departments. One coordinated workflow.</p>
        </div>
      </footer>
    </main>
  );
}

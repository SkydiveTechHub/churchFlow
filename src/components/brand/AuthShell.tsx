import type { ReactNode } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Logo } from "./Logo";

const POINTS = [
  "Every department and team in one place",
  "Clear owners, deadlines and review",
  "Handoffs that show what is waiting on whom",
];

/** Two-panel frame for sign-in, sign-up and account pages: brand on the left, the form on the right. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="brand-panel hidden flex-col justify-between p-12 text-white lg:flex">
        <Link href="/" className="self-start"><Logo size={34} inverse /></Link>
        <div>
          <p className="font-brand text-4xl font-semibold leading-[1.15] tracking-tight">Keep every team moving.</p>
          <ul className="mt-8 space-y-4">
            {POINTS.map((p) => <li key={p} className="flex items-center gap-3 text-[15px] text-white/80"><CheckCircle2 size={18} className="shrink-0 text-accent" />{p}</li>)}
          </ul>
        </div>
        <p className="text-sm text-white/50">One church. Many departments. One coordinated workflow.</p>
      </aside>
      <div className="flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm space-y-4">
          <p className="mb-6 flex justify-center lg:hidden"><Logo size={34} /></p>
          {children}
        </div>
      </div>
    </main>
  );
}

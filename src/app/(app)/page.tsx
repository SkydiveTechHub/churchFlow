"use client";

import { useStore } from "@/lib/store";
import { WorkerHome } from "@/components/home/WorkerHome";
import { LeaderHome } from "@/components/home/LeaderHome";

export default function HomePage() {
  const { role } = useStore();
  return role === "worker" ? <WorkerHome /> : <LeaderHome />;
}

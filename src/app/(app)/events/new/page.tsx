import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { Button, EmptyState } from "@/components/ui";

export default function NewEventPage() {
  return (
    <EmptyState
      icon={<CalendarDays size={22} />}
      title="Creating events isn't available yet"
      body="Events will be connected after tasks. Nothing entered here would be saved."
      action={<Link href="/events"><Button>Back to events</Button></Link>}
    />
  );
}

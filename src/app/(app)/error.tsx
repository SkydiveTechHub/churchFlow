"use client";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-md flex-col justify-center px-6">
      <h1 className="text-xl font-semibold">We couldn&apos;t load this page</h1>
      <p className="mt-2 text-sm text-ink-2">This is usually a brief connection problem. Try again in a moment.</p>
      <button onClick={reset} className="mt-4 inline-flex h-10 w-fit items-center rounded-lg bg-primary px-4 text-sm font-medium text-white">Try again</button>
    </main>
  );
}

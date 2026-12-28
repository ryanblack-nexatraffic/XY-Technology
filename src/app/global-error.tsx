"use client";
import "./globals.css";

export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en"><body>
      <title>Something went wrong | XY Technology</title>
      <main className="mx-auto flex min-h-[100dvh] max-w-md flex-col items-start justify-center px-5">
        <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
        <p className="mt-2 text-muted">Your data is safe. Please try again, and tell your Admin if this keeps happening.</p>
        <button type="button" onClick={() => reset()} className="mt-6 min-h-11 rounded-control bg-brand px-4 text-sm font-medium text-on-brand">Try again</button>
      </main>
    </body></html>
  );
}

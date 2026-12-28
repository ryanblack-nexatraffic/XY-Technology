"use client";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { Button } from "@/components/ui";

export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="max-w-md py-16">
      <h1 className="text-2xl font-semibold tracking-tight">This page could not be loaded</h1>
      <p className="mt-2 text-muted">Your data is safe. Try again in a moment. If it keeps happening, share this reference with your Admin: <span className="font-mono text-ink">{error.digest ?? "none"}</span></p>
      <Button variant="primary" className="mt-6" disabled={pending} onClick={() => start(() => { router.refresh(); reset(); })}>Try again</Button>
    </div>
  );
}

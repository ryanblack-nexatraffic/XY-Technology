import { LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-start justify-center px-5">
      <h1 className="text-2xl font-semibold tracking-tight">We could not find that page</h1>
      <p className="mt-2 text-muted">It may have been removed, or your role may not have access to it.</p>
      <LinkButton href="/dashboard" variant="primary" className="mt-6">Go to dashboard</LinkButton>
    </main>
  );
}

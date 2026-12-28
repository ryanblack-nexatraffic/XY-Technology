import { cx } from "./ui";

export function Mark({ className }: { className?: string }) {
  return <span aria-hidden className={cx("grid size-9 shrink-0 place-items-center rounded-control bg-brand text-sm font-bold tracking-tight text-on-brand", className)}>XY</span>;
}

/** The frame shared by sign-in, password change and first-time setup. */
export function PublicFrame({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <main className="min-h-[100dvh] px-5 py-10 sm:py-16">
      <div className={cx("mx-auto w-full", wide ? "max-w-3xl" : "max-w-sm")}>
        <div className="mb-8 flex items-center gap-3"><Mark /><span className="text-[15px] font-semibold tracking-tight">XY Technology</span></div>
        {children}
      </div>
    </main>
  );
}

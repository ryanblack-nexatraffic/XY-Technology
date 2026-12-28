"use client";
import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return <Sonner position="bottom-right" gap={8} toastOptions={{ unstyled: true, classNames: {
    toast: "flex w-full items-start gap-3 rounded-card border border-line bg-surface px-4 py-3 text-[13px] text-ink shadow-pop sm:w-[356px]",
    icon: "mt-0.5", success: "[&_[data-icon]]:text-good", error: "[&_[data-icon]]:text-bad",
  } }} />;
}

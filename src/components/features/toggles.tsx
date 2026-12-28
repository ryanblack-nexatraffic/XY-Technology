"use client";
import { setToggle } from "@/actions/admin";
import { SavingSwitch } from "../form";

export function ToggleSwitch({ kind, name, label, on }: { kind: "alert" | "automation"; name: string; label: string; on: boolean }) {
  return <SavingSwitch checked={on} label={label} action={(next) => setToggle({ kind, key: name, on: next })} />;
}

"use client";
import { setToggle } from "@/actions/admin";
import { SavingSwitch } from "../form";

export function ToggleSwitch({ kind, name, label, on }: { kind: "alert" | "automation"; name: string; label: string; on: boolean }) {
  return <SavingSwitch checked={on} label={label} askOff={kind === "automation" ? { title: "Turn this rule off?", body: `The app will no longer do this for you: ${label.charAt(0).toLowerCase()}${label.slice(1)}. It affects everyone from now on.`, confirm: "Turn off" } : undefined} action={(next) => setToggle({ kind, key: name, on: next })} />;
}

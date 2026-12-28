"use client";
import { useTransition } from "react";
import { signOut } from "@/actions/auth";
import { useConfirm } from "./confirm";
import { Button } from "./ui";

export function SignOutButton() {
  const [pending, start] = useTransition();
  const confirm = useConfirm();
  return <Button variant="quiet" disabled={pending} onClick={async () => { if (await confirm({ tone: "primary", title: "Sign out?", body: "Anything you have typed but not saved is lost.", confirm: "Sign out" })) start(() => signOut()); }}>{pending ? "Signing out..." : "Sign out"}</Button>;
}

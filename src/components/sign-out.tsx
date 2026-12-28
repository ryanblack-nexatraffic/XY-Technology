"use client";
import { useTransition } from "react";
import { signOut } from "@/actions/auth";
import { Button } from "./ui";

export function SignOutButton() {
  const [pending, start] = useTransition();
  return <Button variant="quiet" disabled={pending} onClick={() => start(() => signOut())}>{pending ? "Signing out..." : "Sign out"}</Button>;
}

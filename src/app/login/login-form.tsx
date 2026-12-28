"use client";
import { Eye, EyeSlash } from "@phosphor-icons/react";
import { useState } from "react";
import { signIn } from "@/actions/auth";
import { FormError, Input, useAction, values } from "@/components/form";
import { Button } from "@/components/ui";

export function LoginForm() {
  const { pending, error, submit } = useAction();
  const [show, setShow] = useState(false);
  return (
    <form className="mt-6 space-y-4" onSubmit={(e) => { const v = values(e); submit(() => signIn(v), { quiet: true }); }}>
      <Input label="Email" name="email" type="email" autoComplete="username" required autoFocus />
      <div className="relative">
        <Input label="Password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required />
        <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute bottom-0 right-0 grid size-11 place-items-center text-muted hover:text-ink sm:size-10">{show ? <EyeSlash size={18} /> : <Eye size={18} />}</button>
      </div>
      <FormError>{error}</FormError>
      <Button type="submit" variant="primary" className="w-full" disabled={pending}>{pending ? "Signing in..." : "Sign in"}</Button>
    </form>
  );
}

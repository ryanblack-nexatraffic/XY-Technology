"use client";
import { signIn } from "@/actions/auth";
import { Form, FormError, Input, PasswordInput, useAction, values } from "@/components/form";
import { Button } from "@/components/ui";

export function LoginForm() {
  const { pending, error, submit } = useAction();
  return (
    <Form className="mt-6 space-y-4" onSubmit={(e) => { const v = values(e); submit(() => signIn(v), { quiet: true }); }}>
      <Input label="Email" name="email" type="email" autoComplete="username" required autoFocus />
      <PasswordInput label="Password" name="password" autoComplete="current-password" required />
      <FormError>{error}</FormError>
      <Button type="submit" variant="primary" className="w-full" disabled={pending}>{pending ? "Signing in..." : "Sign in"}</Button>
    </Form>
  );
}

"use client";
import { changePassword } from "@/actions/auth";
import { useConfirm } from "@/components/confirm";
import { Form, FormError, PasswordInput, useAction, values } from "@/components/form";
import { Button } from "@/components/ui";

export function PasswordForm({ email, first }: { email: string; first: boolean }) {
  const confirm = useConfirm();
  const { pending, error, fields, submit } = useAction();
  return (
    <Form className="mt-6 space-y-4" onSubmit={async (e) => {
      const v = values(e);
      if (!first && !(await confirm({ tone: "primary", title: "Change your password?", body: "You stay signed in here. Every other device is signed out.", confirm: "Change password" }))) return;
      submit(() => changePassword(v), { quiet: true });
    }}>
      <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
      <PasswordInput label="Current password" name="current" autoComplete="current-password" required error={fields.current} />
      <PasswordInput label="New password" name="next" autoComplete="new-password" required minLength={10} maxLength={72} hint="At least 10 characters, with letters and numbers." error={fields.next} />
      <PasswordInput label="Repeat new password" name="confirm" autoComplete="new-password" required error={fields.confirm} />
      {!Object.keys(fields).length && <FormError>{error}</FormError>}
      <Button type="submit" variant="primary" className="w-full" disabled={pending}>{pending ? "Saving..." : "Save new password"}</Button>
    </Form>
  );
}

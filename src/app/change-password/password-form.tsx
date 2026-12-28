"use client";
import { changePassword } from "@/actions/auth";
import { FormError, Input, useAction, values } from "@/components/form";
import { Button } from "@/components/ui";

export function PasswordForm({ email }: { email: string }) {
  const { pending, error, fields, submit } = useAction();
  return (
    <form className="mt-6 space-y-4" onSubmit={(e) => { const v = values(e); submit(() => changePassword(v), { quiet: true }); }}>
      <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
      <Input label="Current password" name="current" type="password" autoComplete="current-password" required error={fields.current} />
      <Input label="New password" name="next" type="password" autoComplete="new-password" required minLength={10} maxLength={72} hint="At least 10 characters, with letters and numbers." error={fields.next} />
      <Input label="Repeat new password" name="confirm" type="password" autoComplete="new-password" required error={fields.confirm} />
      {!Object.keys(fields).length && <FormError>{error}</FormError>}
      <Button type="submit" variant="primary" className="w-full" disabled={pending}>{pending ? "Saving..." : "Save new password"}</Button>
    </form>
  );
}

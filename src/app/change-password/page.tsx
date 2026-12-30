import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignOutButton } from "@/components/sign-out";
import { PublicFrame } from "@/components/brand";
import { TextLink } from "@/components/ui";
import { currentProfile } from "@/lib/session";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Change password" };

export default async function ChangePasswordPage() {
  const user = await currentProfile();
  if (!user || !user.active) redirect("/login");
  return (
    <PublicFrame>
      <h1 className="text-2xl font-semibold tracking-tight">{user.must_change_password ? "Choose your own password" : "Change password"}</h1>
      <p className="mt-1.5 text-muted">{user.must_change_password ? "Your current password is temporary. Replace it to start using the app." : "Other devices signed in to your account will be signed out."}</p>
      <PasswordForm email={user.email} first={user.must_change_password} />
      <div className="mt-6">{user.must_change_password ? <SignOutButton /> : <TextLink href="/dashboard">Back to dashboard</TextLink>}</div>
    </PublicFrame>
  );
}

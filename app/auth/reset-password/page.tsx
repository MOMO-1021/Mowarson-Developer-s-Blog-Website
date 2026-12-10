import type { Metadata } from "next";
import { AuthForm } from "@/app/auth/components/auth-form";

export const metadata: Metadata = {
  title: "Reset password",
  robots: {
    index: false,
    follow: false,
  },
};

interface ResetPasswordPageProps {
  searchParams: Promise<{ token?: string; error?: string }>;
}

export default async function ResetPasswordPage({
  searchParams,
}: ResetPasswordPageProps) {
  const params = await searchParams;
  return (
    <AuthForm
      view="reset-password"
      token={params.token}
      invalidToken={params.error === "INVALID_TOKEN"}
    />
  );
}

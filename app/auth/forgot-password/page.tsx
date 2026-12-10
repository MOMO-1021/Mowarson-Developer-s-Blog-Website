import type { Metadata } from "next";
import { AuthForm } from "@/app/auth/components/auth-form";

export const metadata: Metadata = {
  title: "Forgot password",
  robots: {
    index: false,
    follow: false,
  },
};

export default function ForgotPasswordPage() {
  return <AuthForm view="forgot-password" />;
}

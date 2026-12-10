import type { Metadata } from "next";
import { AuthForm } from "@/app/auth/components/auth-form";

export const metadata: Metadata = {
  title: "Create account",
  robots: {
    index: false,
    follow: false,
  },
};

export default function SignUpPage() {
  return <AuthForm view="sign-up" />;
}

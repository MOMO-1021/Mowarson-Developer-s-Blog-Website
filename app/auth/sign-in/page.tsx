import type { Metadata } from "next";
import { AuthForm } from "@/app/auth/components/auth-form";

export const metadata: Metadata = {
  title: "Sign in",
  robots: {
    index: false,
    follow: false,
  },
};

export default function SignInPage() {
  return <AuthForm view="sign-in" />;
}

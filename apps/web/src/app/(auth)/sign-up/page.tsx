import type { Metadata } from "next";
import { Suspense } from "react";
import { GoogleSignInForm } from "@/components/auth/google-sign-in-form";

export const metadata: Metadata = { title: "Create account" };

export default function SignUpPage() {
  return (
    <Suspense>
      <GoogleSignInForm createAccount />
    </Suspense>
  );
}

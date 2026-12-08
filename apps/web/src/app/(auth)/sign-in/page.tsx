import type { Metadata } from "next";
import { Suspense } from "react";
import { GoogleSignInForm } from "@/components/auth/google-sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <Suspense>
      <GoogleSignInForm />
    </Suspense>
  );
}

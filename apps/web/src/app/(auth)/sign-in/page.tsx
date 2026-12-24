import { Suspense } from "react";
import { GoogleSignInForm } from "@/components/auth/google-sign-in-form";
import { buildPageMetadata } from "@/lib/site";

export const metadata = buildPageMetadata({ title: "Sign in", path: "/sign-in" });

export default function SignInPage() {
  return (
    <Suspense>
      <GoogleSignInForm />
    </Suspense>
  );
}

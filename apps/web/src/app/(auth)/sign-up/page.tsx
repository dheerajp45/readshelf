import { Suspense } from "react";
import { GoogleSignInForm } from "@/components/auth/google-sign-in-form";
import { buildPageMetadata } from "@/lib/site";

export const metadata = buildPageMetadata({ title: "Create account", path: "/sign-up" });

export default function SignUpPage() {
  return (
    <Suspense>
      <GoogleSignInForm createAccount />
    </Suspense>
  );
}

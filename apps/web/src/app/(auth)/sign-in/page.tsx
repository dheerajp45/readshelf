import { Suspense } from "react";
import { GoogleSignInForm } from "@/components/auth/google-sign-in-form";
import { buildPageMetadata } from "@/lib/site";

export const metadata = buildPageMetadata({
  title: "Sign in",
  path: "/sign-in",
  description:
    "Sign in to Readshelf with email or Google and pick up your books where you left off.",
});

export default function SignInPage() {
  return (
    <Suspense>
      <GoogleSignInForm />
    </Suspense>
  );
}

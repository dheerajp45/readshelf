import { Suspense } from "react";
import { GoogleSignInForm } from "@/components/auth/google-sign-in-form";
import { buildPageMetadata } from "@/lib/site";

export const metadata = buildPageMetadata({
  title: "Create account",
  path: "/sign-up",
  description:
    "Create a Readshelf account with email or Google to keep your PDF and EPUB books, notes and reading place together.",
});

export default function SignUpPage() {
  return (
    <Suspense>
      <GoogleSignInForm createAccount />
    </Suspense>
  );
}

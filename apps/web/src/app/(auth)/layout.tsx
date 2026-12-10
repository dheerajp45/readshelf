import { AuthBook } from "@/components/auth/auth-book";

/** Auth pages: an open book on a quiet surface. */
export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <AuthBook>{children}</AuthBook>;
}

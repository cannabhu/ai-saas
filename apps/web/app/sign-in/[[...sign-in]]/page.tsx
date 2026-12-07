import { SignIn } from "@clerk/nextjs";
import { AUTH_APPEARANCE } from "../../../lib/auth/clerk-appearance";
import { AuthShell } from "../auth-shell";

export default function SignInPage() {
  return (
    <AuthShell>
      <SignIn appearance={AUTH_APPEARANCE} />
    </AuthShell>
  );
}

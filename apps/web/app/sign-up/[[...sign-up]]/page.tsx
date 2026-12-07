import { SignUp } from "@clerk/nextjs";
import { AUTH_APPEARANCE } from "../../../lib/auth/clerk-appearance";
import { AuthShell } from "../../sign-in/auth-shell";

export default function SignUpPage() {
  return (
    <AuthShell>
      <SignUp appearance={AUTH_APPEARANCE} />
    </AuthShell>
  );
}

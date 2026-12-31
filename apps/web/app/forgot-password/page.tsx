import { AuthFrame } from "../../components/auth-frame";
import { ForgotPassword } from "../../components/forgot-password";

export default function Page() {
  return (
    <AuthFrame>
      <ForgotPassword />
    </AuthFrame>
  );
}

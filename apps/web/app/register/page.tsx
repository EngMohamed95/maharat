import { AuthFrame } from "../../components/auth-frame";
import { RegisterForm } from "../../components/register-form";

export default async function Register({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; tutor?: string }>;
}) {
  const query = await searchParams;
  return (
    <AuthFrame>
      <RegisterForm applying={query.kind === "tutor"} tutor={query.tutor} />
    </AuthFrame>
  );
}

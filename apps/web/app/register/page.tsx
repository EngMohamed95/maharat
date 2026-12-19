import Link from "next/link";
import { RegisterForm } from "../../components/register-form";

export default async function Register({searchParams}:{searchParams:Promise<{kind?:string;tutor?:string}>}) {
  const query = await searchParams;
  return <main dir="rtl" className="mx-auto min-h-screen max-w-xl px-4 py-10">
    <Link className="mb-8 block text-center text-2xl font-black" href="/">MAHARAT<span className="text-coral">.</span></Link>
    <RegisterForm applying={query.kind==="tutor"} tutor={query.tutor}/>
  </main>;
}

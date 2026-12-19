import Link from "next/link";
import { LoginForm } from "../../components/login-form";

export default function LoginPage() {
  return <main dir="rtl" className="grid min-h-screen place-items-center bg-sand px-5 py-12"><div className="w-full max-w-md"><Link href="/" className="mb-8 block text-center text-2xl font-black">MAHARAT<span className="text-coral">.</span></Link><LoginForm /></div></main>;
}


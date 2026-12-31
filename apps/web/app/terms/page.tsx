import type { Metadata } from "next";
import { Legal } from "../../components/legal";

export const metadata: Metadata = { title: "الشروط والأحكام | مهارات" };

export default function Page() {
  return <Legal page="terms" />;
}

import type { Metadata } from "next";
import { Legal } from "../../components/legal";

export const metadata: Metadata = { title: "سياسة الخصوصية | مهارات" };

export default function Page() {
  return <Legal page="privacy" />;
}

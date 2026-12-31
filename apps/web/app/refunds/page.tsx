import type { Metadata } from "next";
import { Legal } from "../../components/legal";

export const metadata: Metadata = { title: "سياسة الإلغاء والاسترجاع | مهارات" };

export default function Page() {
  return <Legal page="refunds" />;
}

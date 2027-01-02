import { Pay } from "../../../components/invoices";

export default async function PayPage({ params }: { params: Promise<{ id: string }> }) {
  return <Pay id={(await params).id} />;
}

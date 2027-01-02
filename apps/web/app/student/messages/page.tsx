"use client";
import { DashboardTab } from "../../../components/dashboard-tab";
import { Messages } from "../../../components/messages";
import { useText } from "../../../components/ui";

export default function Page() {
  const tx = useText();
  return (
    <DashboardTab role="student" title={tx("الرسائل", "Messages")} subtitle={tx("محادثاتك مع معلّميك.", "Conversations with your tutors.")}>
      <Messages />
    </DashboardTab>
  );
}

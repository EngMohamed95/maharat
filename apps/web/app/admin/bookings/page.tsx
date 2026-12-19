"use client";

import { AdminBookings } from "../../../components/admin-bookings";
import { AdminPage } from "../../../components/admin-page";
import { Panel } from "../../../components/dashboard-shell";

export default function AdminBookingsPage() {
  return (
    <AdminPage title="الحجوزات" subtitle="كل حجوزات المنصة مع الدفع والعمولة، مع إمكانية الإلغاء والاسترداد أو تأكيد الإتمام.">
      {(summary, reload) => (
        <Panel title="سجل الحجوزات" hint={`${summary.stats.bookingsToday} حجزًا اليوم`}>
          <AdminBookings onChange={reload} />
        </Panel>
      )}
    </AdminPage>
  );
}

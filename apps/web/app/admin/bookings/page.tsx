"use client";
import { useText } from "../../../components/ui";

import { AdminBookings } from "../../../components/admin-bookings";
import { AdminPage } from "../../../components/admin-page";
import { Panel } from "../../../components/dashboard-shell";

export default function AdminBookingsPage() {
  const tx = useText();
  return (
    <AdminPage
      title={tx("الحجوزات", "Bookings")}
      subtitle={tx(
        "راجع الحجوزات وأكّد إتمام الدروس أو ألغِها.", "Review bookings, cancel lessons or mark them complete.",
      )}
    >
      {(summary, reload) => (
        <Panel
          title={tx("سجل الحجوزات", "Booking history")}
          hint={`${summary.stats.bookingsToday}${tx(" حجزًا اليوم", " bookings today")}`}
        >
          <AdminBookings onChange={reload} />
        </Panel>
      )}
    </AdminPage>
  );
}

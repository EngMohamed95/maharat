// Keep free passes valid for courses listed before the temporary price change.
export function freeSeat(coursePrice: number | null, seat: {priceMinor: number; paymentReference: string}) {
  return seat.priceMinor === 0 && (coursePrice === 0 || seat.paymentReference.startsWith("free_course_"));
}

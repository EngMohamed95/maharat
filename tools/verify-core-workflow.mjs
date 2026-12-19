const API = process.env.API_URL ?? "http://127.0.0.1:4000/api";

function mergeCookies(current, response) {
  const jar = new Map(current.split("; ").filter(Boolean).map((item) => item.split(/=(.*)/s).slice(0, 2)));
  for (const item of response.headers.getSetCookie()) {
    const [pair] = item.split(";");
    const [name, value] = pair.split(/=(.*)/s).slice(0, 2);
    jar.set(name, value);
  }
  return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
}

async function login(email) {
  let cookies = "";
  const csrfResponse = await fetch(`${API}/auth/csrf`);
  cookies = mergeCookies(cookies, csrfResponse);
  const { csrfToken } = await csrfResponse.json();
  const response = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-csrf-token": csrfToken, cookie: cookies },
    body: JSON.stringify({ email, password: "Demo123!" }),
  });
  if (!response.ok) throw new Error(`Login failed for ${email}: ${response.status}`);
  cookies = mergeCookies(cookies, response);
  const payload = await response.json();
  return { cookies, csrfToken: payload.csrfToken, user: payload.user };
}

async function api(path, session, options = {}) {
  return fetch(`${API}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...(session ? { cookie: session.cookies, "x-csrf-token": session.csrfToken } : {}),
      ...options.headers,
    },
  });
}

const tutorsResponse = await api("/tutors");
if (!tutorsResponse.ok) throw new Error(`Tutor list failed: ${tutorsResponse.status}`);
const tutors = await tutorsResponse.json();
if (!tutors.length) throw new Error("Seeded tutor is missing");

const [studentOne, studentTwo, tutor, admin] = await Promise.all([
  login("student@maharat.local"),
  login("student2@maharat.local"),
  login("tutor@maharat.local"),
  login("admin@maharat.local"),
]);

const slots = await api("/tutors/" + tutor.user.id + "/slots?duration=60").then(r => r.json());
if (!slots.length) throw new Error("No available slots for the demo tutor");
const start = new Date(slots.at(-1));
const end = new Date(start.getTime() + 60 * 60 * 1000);
const body = JSON.stringify({ tutorId: tutor.user.id, type: "REGULAR", startsAt: start.toISOString(), endsAt: end.toISOString() });

const attempts = await Promise.all([
  api("/bookings", studentOne, { method: "POST", body }),
  api("/bookings", studentTwo, { method: "POST", body }),
]);
const statuses = attempts.map((response) => response.status).sort();
if (statuses.join(",") !== "201,409") throw new Error(`Expected one 201 and one 409 from concurrent booking, received ${statuses}`);
const winnerIndex = attempts.findIndex((response) => response.status === 201);
const winner = winnerIndex === 0 ? studentOne : studentTwo;
const loser = winnerIndex === 0 ? studentTwo : studentOne;
const booking = await attempts[winnerIndex].json();

const [studentRows, tutorRows, adminRows, loserRows] = await Promise.all([
  api("/bookings/me", winner).then((response) => response.json()),
  api("/bookings/me", tutor).then((response) => response.json()),
  api("/bookings/me", admin).then((response) => response.json()),
  api("/bookings/me", loser).then((response) => response.json()),
]);

const checks = {
  bookingConfirmed: booking.status === "CONFIRMED",
  counterpartyEmailHidden: !("email" in booking.student) && !("email" in booking.tutor),
  paymentCaptured: studentRows.find((row) => row.id === booking.id)?.payments?.[0]?.status === "CAPTURED",
  studentSeesBooking: studentRows.some((row) => row.id === booking.id),
  tutorSeesBooking: tutorRows.some((row) => row.id === booking.id),
  adminSeesBooking: adminRows.some((row) => row.id === booking.id),
  otherStudentIsolated: !loserRows.some((row) => row.id === booking.id),
  unauthorizedDenied: (await api("/bookings/me")).status === 401,
  crossUserCancelDenied: (await api(`/bookings/${booking.id}/cancel`, loser, { method: "PATCH" })).status === 403,
  tutorPrivilegeEscalationDenied: (await api("/bookings", tutor, { method: "POST", body })).status === 403,
};

// Dashboards return role-specific summaries computed from PostgreSQL.
const [studentSummary, tutorSummary, adminSummary] = await Promise.all(
  [winner, tutor, admin].map((session) => api("/dashboard/summary", session).then((response) => response.json())),
);
checks.studentSummaryCountsBooking = studentSummary.role === "STUDENT" && studentSummary.stats.upcomingLessons >= 1;
checks.tutorSummaryCountsBooking = tutorSummary.role === "TUTOR" && tutorSummary.stats.upcomingLessons >= 1;
checks.adminSummaryHasTotals = adminSummary.role === "ADMIN" && adminSummary.stats.totalUsers >= 4;
checks.dashboardRequiresSession = (await api("/dashboard/summary")).status === 401;
checks.adminEndpointsDenyStudent = (await api("/admin/tutor-applications", winner)).status === 403;
checks.adminEndpointsDenyTutor = (await api("/admin/activity", tutor)).status === 403;

// Lifecycle: a future lesson cannot be completed; students cannot complete; cancellation refunds and is single-shot.
checks.completeBeforeEndRejected = (await api(`/bookings/${booking.id}/complete`, tutor, { method: "PATCH" })).status === 409;
checks.studentCannotComplete = (await api(`/bookings/${booking.id}/complete`, winner, { method: "PATCH" })).status === 403;
const cancelResponse = await api(`/bookings/${booking.id}/cancel`, winner, { method: "PATCH" });
const cancelled = await cancelResponse.json();
checks.ownerCancelSucceeds = cancelResponse.ok && cancelled.status === "CANCELLED";
checks.cancelRefundsPayment = cancelled.payments?.[0]?.status === "REFUNDED";
checks.doubleCancelRejected = (await api(`/bookings/${booking.id}/cancel`, winner, { method: "PATCH" })).status === 409;
const rebook = await api("/bookings", loser, { method: "POST", body });
checks.cancelledSlotReusable = rebook.status === 201;
if (rebook.ok) {
  // Release the slot again so the workflow can be re-run immediately.
  const rebooked = await rebook.json();
  checks.replayReturnsActiveBooking = (await api("/bookings", loser, { method: "POST", body }).then((response) => response.json())).id === rebooked.id;
  checks.tutorCanCancelOwnLesson = (await api(`/bookings/${rebooked.id}/cancel`, tutor, { method: "PATCH" })).status === 200;
  // The same student can book the same slot again after a cancellation and gets a new, active booking.
  const again = await api("/bookings", loser, { method: "POST", body });
  const againBody = await again.json();
  checks.sameStudentRebooksAfterCancel = again.status === 201 && againBody.id !== rebooked.id && againBody.status === "CONFIRMED";
  if (again.ok) await api(`/bookings/${againBody.id}/cancel`, loser, { method: "PATCH" });
}

// Database-backed fixtures for flows that cannot be produced through the public API alone.
const pg = (await import("pg")).default;
const db = new pg.Client({ connectionString: process.env.DATABASE_URL ?? "postgresql://maharat:local_development_only@127.0.0.1:5432/maharat" });
await db.connect();
const suffix = Date.now().toString(36);
let applicantId;
try {
  // A lesson that already ended can be completed by its tutor exactly once.
  const pastStart = new Date(Date.now() - (400 + Math.floor(Math.random() * 300)) * 24 * 60 * 60 * 1000);
  pastStart.setUTCMinutes(Math.floor(Math.random() * 4) * 15, 0, 0);
  const pastEnd = new Date(pastStart.getTime() + 60 * 60 * 1000);
  const past = await db.query(
    `INSERT INTO "Booking" (id, "studentId", "tutorId", type, status, "startsAt", "endsAt", "timeZone", "priceMinor", currency,
       "commissionBasisPoints", "platformFeeMinor", "tutorEarningsMinor", "updatedAt")
     VALUES (gen_random_uuid(), $1, $2, 'REGULAR', 'CONFIRMED', $3, $4, 'Africa/Cairo', 1800, 'USD', 1500, 270, 1530, now())
     RETURNING id`,
    [studentTwo.user.id, tutor.user.id, pastStart, pastEnd],
  );
  const pastId = past.rows[0].id;
  const completeResponse = await api(`/bookings/${pastId}/complete`, tutor, { method: "PATCH" });
  const completed = await completeResponse.json();
  checks.tutorCompletesEndedLesson = completeResponse.ok && completed.status === "COMPLETED" && completed.lessonSession?.status === "COMPLETED";
  checks.doubleCompleteRejected = (await api(`/bookings/${pastId}/complete`, tutor, { method: "PATCH" })).status === 409;
  checks.studentCannotCancelPastLesson = (await api(`/bookings/${pastId}/cancel`, studentTwo, { method: "PATCH" })).status === 409;

  // Tutor application review: approve grants the TUTOR role and lists the tutor publicly; a decided application is final.
  const applicant = await db.query(
    `INSERT INTO "User" (id, email, "passwordHash", "displayName", "updatedAt") VALUES (gen_random_uuid(), $1, 'not-a-login', 'Workflow Applicant', now()) RETURNING id`,
    [`workflow-${suffix}@maharat.local`],
  );
  applicantId = applicant.rows[0].id;
  await db.query(
    `INSERT INTO "TutorProfile" (id, "userId", slug, headline, biography, "hourlyRateMinor", currency, status, "updatedAt")
     VALUES (gen_random_uuid(), $1, $2, 'Workflow applicant headline', 'Workflow applicant biography', 1000, 'USD', 'PENDING_APPROVAL', now())`,
    [applicantId, `workflow-${suffix}`],
  );
  const application = await db.query(
    `INSERT INTO "TutorApplication" (id, "applicantId", status, "submittedAt", "updatedAt") VALUES (gen_random_uuid(), $1, 'SUBMITTED', now(), now()) RETURNING id`,
    [applicantId],
  );
  const applicationId = application.rows[0].id;
  const queue = await api("/admin/tutor-applications", admin).then((response) => response.json());
  checks.adminSeesSubmittedApplication = queue.some((row) => row.id === applicationId);
  checks.studentCannotApprove = (await api(`/admin/tutor-applications/${applicationId}/approve`, winner, { method: "PATCH", body: "{}" })).status === 403;
  const approveResponse = await api(`/admin/tutor-applications/${applicationId}/approve`, admin, { method: "PATCH", body: JSON.stringify({ notes: "workflow check" }) });
  checks.adminApprovesApplication = approveResponse.ok && (await approveResponse.json()).status === "APPROVED";
  checks.decidedApplicationIsFinal = (await api(`/admin/tutor-applications/${applicationId}/reject`, admin, { method: "PATCH", body: "{}" })).status === 409;
  const roles = await db.query(`SELECT r.name FROM "UserRole" ur JOIN "Role" r ON r.id = ur."roleId" WHERE ur."userId" = $1`, [applicantId]);
  checks.approvalGrantsTutorRole = roles.rows.some((row) => row.name === "TUTOR");
  checks.approvedTutorListedPublicly = (await api("/tutors").then((response) => response.json())).some((row) => row.userId === applicantId);
  const activity = await api("/admin/activity?action=tutor_application.", admin).then((response) => response.json());
  checks.approvalAudited = activity.items.some((row) => row.resourceId === applicationId && row.action === "tutor_application.approved");
  const logins = await api("/admin/activity?action=auth.login&pageSize=5", admin).then((response) => response.json());
  checks.loginAudited = logins.total > 0 && logins.items.every((row) => row.action === "auth.login");

  // Admin user management: search, role filter, and suspension that revokes sessions immediately.
  const users = await api(`/admin/users?search=${encodeURIComponent("student2@")}`, admin).then((response) => response.json());
  checks.adminSearchesUsers = users.total === 1 && users.items[0].id === studentTwo.user.id && !("passwordHash" in users.items[0]);
  const tutorsOnly = await api("/admin/users?role=TUTOR&pageSize=100", admin).then((response) => response.json());
  checks.adminFiltersUsersByRole = tutorsOnly.items.length > 0 && tutorsOnly.items.every((row) => row.roles.includes("TUTOR"));
  checks.usersEndpointDeniesTutor = (await api("/admin/users", tutor)).status === 403;
  checks.adminCannotSuspendSelf = (await api(`/admin/users/${admin.user.id}/status`, admin, { method: "PATCH", body: JSON.stringify({ status: "SUSPENDED" }) })).status === 400;
  checks.invalidStatusRejected = (await api(`/admin/users/${studentTwo.user.id}/status`, admin, { method: "PATCH", body: JSON.stringify({ status: "DELETED" }) })).status === 400;
  try {
    const suspend = await api(`/admin/users/${studentTwo.user.id}/status`, admin, { method: "PATCH", body: JSON.stringify({ status: "SUSPENDED" }) });
    checks.adminSuspendsUser = suspend.ok && (await suspend.json()).status === "SUSPENDED";
    checks.suspensionRevokesSessions = (await api("/bookings/me", studentTwo)).status === 401;
    checks.suspendedUserCannotLogin = await login("student2@maharat.local").then(() => false, () => true);
    checks.doubleSuspendRejected = (await api(`/admin/users/${studentTwo.user.id}/status`, admin, { method: "PATCH", body: JSON.stringify({ status: "SUSPENDED" }) })).status === 409;
  } finally {
    const reactivate = await api(`/admin/users/${studentTwo.user.id}/status`, admin, { method: "PATCH", body: JSON.stringify({ status: "ACTIVE" }) });
    checks.adminReactivatesUser = reactivate.ok;
    if (!reactivate.ok) await db.query(`UPDATE "User" SET status = 'ACTIVE' WHERE id = $1`, [studentTwo.user.id]);
  }
  checks.reactivatedUserCanLogin = await login("student2@maharat.local").then(() => true, () => false);

  const adminBookings = await api(`/admin/bookings?status=COMPLETED&pageSize=5`, admin).then((response) => response.json());
  checks.adminListsBookingsByStatus = adminBookings.total > 0 && adminBookings.items.every((row) => row.status === "COMPLETED");
  // studentTwo may have won the booking but its original session was revoked above.
  checks.adminBookingsDeniesStudent = (await api("/admin/bookings", studentOne)).status === 403;
} finally {
  if (applicantId) {
    await db.query(`DELETE FROM "TutorApplication" WHERE "applicantId" = $1`, [applicantId]);
    await db.query(`DELETE FROM "User" WHERE id = $1`, [applicantId]);
  }
  await db.end();
}

if (Object.values(checks).some((passed) => !passed)) throw new Error(`Workflow verification failed: ${JSON.stringify(checks)}`);
console.log(JSON.stringify({ bookingId: booking.id, concurrentStatuses: statuses, ...checks }, null, 2));

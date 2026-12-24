"use client";
import { useText, DataTable } from "./ui";
import { localText } from "../lib/locale";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiError,
  apiGet,
  apiMutate,
  formatDateTime,
  formatRelative,
  stateFromError,
  type LoadState,
} from "../lib/api";
import { AdminPasswordDialog } from "./admin-password-dialog";
import { FilterTabs, Pager, type Paged } from "./admin-page";

type AdminUser = {
  id: string;
  email: string;
  displayName: string;
  status: "ACTIVE" | "SUSPENDED" | "DELETED";
  createdAt: string;
  roles: string[];
  tutorProfile: { status: string } | null;
  lastSeenAt: string | null;
  bookingCount: number;
};

const roleLabels: Record<string, string> = {
  STUDENT: localText("طالب", "Student"),
  TUTOR: localText("معلّم", "Tutor"),
  ADMIN: localText("إدارة", "Admin"),
};
const roleFilters = [
  ["", localText("الكل", "All")],
  ["STUDENT", localText("الطلاب", "Students")],
  ["TUTOR", localText("المعلّمون", "Tutors")],
  ["ADMIN", localText("الإدارة", "Admin")],
] as const;
const statusFilters = [
  ["", localText("كل الحالات", "All statuses")],
  ["ACTIVE", localText("نشط", "Active")],
  ["SUSPENDED", localText("موقوف", "Suspended")],
] as const;

export function AdminUsers({ currentUserId, onChange }: { currentUserId: string; onChange?: () => void }) {
  const tx = useText();
  const [role, setRole] = useState<(typeof roleFilters)[number][0]>("");
  const [status, setStatus] = useState<(typeof statusFilters)[number][0]>("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<AdminUser> | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [target, setTarget] = useState<AdminUser | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Debounce the search box so typing does not fire a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const requestId = useRef(0);
  const load = useCallback(() => {
    const id = ++requestId.current;
    const query = new URLSearchParams({
      page: String(page),
      pageSize: "15",
      ...(role ? { role } : {}),
      ...(status ? { status } : {}),
      ...(search ? { search } : {}),
    });
    apiGet<Paged<AdminUser>>(`/admin/users?${query}`)
      .then((result) => {
        if (id !== requestId.current) return; // a newer request superseded this one
        setData(result);
        setState("ready");
      })
      .catch((error) => {
        if (id === requestId.current) setState(stateFromError(error));
      });
  }, [page, role, status, search]);

  useEffect(load, [load]);

  async function toggle(user: AdminUser) {
    const suspend = user.status === "ACTIVE";
    if (
      suspend &&
      !window.confirm(
        `${tx("إيقاف حساب ", "Suspend ")}${user.displayName}${tx("؟ سيتم تسجيل خروجه فورًا ولن يتمكن من الدخول حتى تتم إعادة التفعيل.", "? They will be signed out and unable to sign in until reactivated.")}`,
      )
    )
      return;
    setBusyId(user.id);
    setNotice(null);
    try {
      await apiMutate(`/admin/users/${user.id}/status`, "PATCH", { status: suspend ? "SUSPENDED" : "ACTIVE" });
      setNotice({
        ok: true,
        text: suspend
          ? `${tx("تم إيقاف حساب ", "Suspended ")}${user.displayName}.`
          : `${tx("تمت إعادة تفعيل حساب ", "Reactivated ")}${user.displayName}.`,
      });
      onChange?.();
    } catch (error) {
      setNotice({
        ok: false,
        text:
          error instanceof ApiError && error.status === 409
            ? tx("تغيّرت حالة الحساب بالفعل. تم تحديث القائمة.", "Status changed. List refreshed.")
            : tx("تعذر تحديث حالة الحساب.", "Unable to update account status."),
      });
    } finally {
      setBusyId(null);
      load();
    }
  }

  const [deleting, setDeleting] = useState<AdminUser | null>(null);
  async function remove(user: AdminUser, adminPassword: string) {
    setBusyId(user.id);
    setDeleting(null);
    try {
      await apiMutate("/admin/users/" + user.id, "DELETE", { adminPassword });
      setNotice({ ok: true, text: "تم حذف حساب " + user.email });
      if (data?.items.length === 1 && page > 1) setPage(page - 1);
      else load();
      onChange?.();
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0;
      setNotice({ ok: false, text: status === 409 ? "سوِّ الحجوزات والكورسات والمدفوعات المعلّقة قبل الحذف." :
        status === 403 ? "تحقق من كلمة مرور الإدارة وصلاحياتك." : "تعذر حذف الحساب. حدّث الصفحة وحاول مجددًا." });
    } finally { setBusyId(null); }
  }
  return (
    <div>
      {deleting && <dialog ref={node => { if (node && !node.open) node.showModal(); }} onCancel={() => setDeleting(null)}
        className="m-auto w-full max-w-md rounded-2xl p-6 text-ink backdrop:bg-black/40">
        <form onSubmit={e => { e.preventDefault(); void remove(deleting, String(new FormData(e.currentTarget).get("password"))); }}>
          <h2 className="text-xl font-bold">حذف الحساب نهائيًا؟</h2>
          <p className="my-3 break-words">{deleting.displayName} — {deleting.email}</p>
          <p>لا يمكن استعادة الحساب بعد الحذف. ستبقى سجلات الدروس والمعاملات السابقة باسم حساب محذوف.</p>
          <label>كلمة مرور الإدارة<input required name="password" type="password" autoComplete="current-password" minLength={8} maxLength={128} className="my-3 block w-full rounded-xl border p-3" /></label>
          <button className="rounded-xl bg-rose-700 px-4 py-2 text-white">تأكيد الحذف</button>
          <button type="button" className="px-4" onClick={() => setDeleting(null)}>إلغاء</button>
        </form>
      </dialog>}
      {target && (
        <AdminPasswordDialog
          user={target}
          self={target.id === currentUserId}
          onCancel={() => setTarget(null)}
          onSaved={() => {
            setNotice({
              ok: true,
              text:
                tx("تم تغيير كلمة مرور ", "Changed password for ") +
                target.email +
                tx(" وتسجيل خروجه من كل الأجهزة.", " and signed them out everywhere."),
            });
            setTarget(null);
            load();
            onChange?.();
          }}
        />
      )}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <input
          aria-label={tx("بحث", "Search")}
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          placeholder={tx("ابحث بالاسم أو البريد الإلكتروني", "Search by name or email")}
          className="min-w-[240px] flex-1 rounded-full bg-[#f6f7f9] px-5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-teal/30"
        />
        <FilterTabs
          value={role}
          options={roleFilters}
          onChange={(value) => {
            setRole(value);
            setPage(1);
          }}
        />
        <FilterTabs
          value={status}
          options={statusFilters}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        />
      </div>
      {notice ? (
        <p
          role="status"
          className={`mb-4 rounded-xl p-3 text-sm font-bold ${notice.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}
        >
          {notice.text}
        </p>
      ) : null}
      {state === "loading" ? (
        <div className="animate-pulse rounded-2xl bg-ink/5 p-6 text-sm text-ink/45">
          {tx("جارٍ تحميل المستخدمين…", "Loading users…")}
        </div>
      ) : null}
      {state !== "loading" && state !== "ready" ? (
        <div className="rounded-2xl bg-rose-50 p-5 text-sm font-bold text-rose-700">
          {tx("تعذر تحميل المستخدمين.", "Unable to load users.")}
        </div>
      ) : null}
      {state === "ready" && data ? (
        data.items.length ? (
          <>
            <div className="overflow-x-auto">
              <DataTable>
                <thead>
                  <tr className="border-b border-ink/10 text-xs text-ink/40">
                    <th className="pb-3 font-bold">{tx("المستخدم", "User")}</th>
                    <th className="pb-3 font-bold">{tx("الأدوار", "Roles")}</th>
                    <th className="pb-3 font-bold">{tx("الحجوزات", "Bookings")}</th>
                    <th className="pb-3 font-bold">{tx("آخر نشاط", "Last active")}</th>
                    <th className="pb-3 font-bold">{tx("تاريخ التسجيل", "Joined")}</th>
                    <th className="pb-3 font-bold">{tx("الحالة", "Status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((user) => {
                    const isAdmin = user.roles.includes("ADMIN");
                    const canToggle = user.id !== currentUserId && !isAdmin;
                    return (
                      <tr key={user.id} className="border-b border-ink/5 last:border-0">
                        <td data-label={tx("المستخدم", "User")} className="py-3">
                          <p className="font-black">{user.displayName}</p>
                          <p className="mt-0.5 text-right text-xs text-ink/60" dir="ltr">
                            {user.email}
                          </p>
                          {user.id !== currentUserId && user.status !== "DELETED" &&
                              <button type="button" disabled={busyId !== null} onClick={() => setDeleting(user)}
                                className="rounded-full bg-rose-700 px-3 py-1 text-xs font-bold text-white disabled:opacity-50">حذف الحساب</button>}
                          {user.status !== "DELETED" && (
                            <button
                              type="button"
                              disabled={busyId !== null}
                              aria-label={tx("تغيير كلمة مرور ", "Change password ") + user.email}
                              onClick={() => {
                                setNotice(null);
                                setTarget(user);
                              }}
                              className="mt-2 rounded-lg border border-teal/30 px-3 py-1.5 text-xs font-bold text-teal hover:bg-teal hover:text-white disabled:opacity-50"
                            >
                              {tx(" تغيير كلمة المرور ", " Change password ")}
                            </button>
                          )}
                        </td>
                        <td data-label={tx("الأدوار", "Roles")} className="py-3">
                          <div className="flex flex-wrap gap-1">
                            {user.roles.length ? (
                              user.roles.map((name) => (
                                <span key={name} className="rounded-full bg-sand px-2.5 py-0.5 text-xs font-bold">
                                  {roleLabels[name] ?? name}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-ink/40">
                                {tx("متقدم بدون دور", "Applicant without a role")}
                              </span>
                            )}
                          </div>
                        </td>
                        <td data-label={tx("الحجوزات", "Bookings")} className="py-3 text-ink/60">
                          {user.bookingCount}
                        </td>
                        <td data-label={tx("آخر نشاط", "Last active")} className="py-3 text-ink/55">
                          {user.lastSeenAt ? formatRelative(user.lastSeenAt) : "—"}
                        </td>
                        <td data-label={tx("تاريخ التسجيل", "Joined")} className="py-3 text-ink/55">
                          {formatDateTime(user.createdAt)}
                        </td>
                        <td data-label={tx("الحالة", "Status")} className="py-3">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${user.status === "ACTIVE" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}
                            >
                              {user.status === "ACTIVE" ? tx("نشط", "Active") : tx("موقوف", "Suspended")}
                            </span>
                            {canToggle ? (
                              <button
                                onClick={() => toggle(user)}
                                disabled={busyId === user.id}
                                className={`rounded-full px-3 py-1 text-xs font-bold disabled:opacity-50 ${user.status === "ACTIVE" ? "border border-rose-200 text-rose-700" : "bg-teal text-white"}`}
                              >
                                {user.status === "ACTIVE"
                                  ? tx("إيقاف", "Suspend")
                                  : tx("إعادة تفعيل", "Reactivate")}
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </DataTable>
            </div>
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        ) : (
          <div className="rounded-2xl bg-[#f6f7f9] p-6 text-center text-sm text-ink/50">
            {tx("لا يوجد مستخدمون مطابقون.", "No matching users.")}
          </div>
        )
      ) : null}
    </div>
  );
}

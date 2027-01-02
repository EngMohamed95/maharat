"use client";
import Link from "next/link";
import { FormEvent } from "react";
import { apiMutate, formatDateTime } from "../lib/api";
import { apiUpload, fileUrl, useLoad } from "../lib/platform";
import { Panel } from "./dashboard-shell";
import { Badge, danger, Empty, field, Loaded, primary, Row, rows, useAction } from "./platform-ui";
import { useText } from "./ui";

type Status = "PENDING" | "VERIFIED" | "REJECTED";
type Mine = {
  profile: { status: string; headline: string; biography: string };
  application: { status: string; reviewNotes: string | null } | null;
  video: { url: string; status: Status } | null;
  documents: { id: string; fileId: string; name: string; type: "IDENTITY" | "CERTIFICATE"; status: Status; uploadedAt: string }[];
};
export function StatusBadge({ status }: { status: Status }) {
  const tx = useText();
  return <Badge tone={status === "VERIFIED" ? "good" : status === "REJECTED" ? "bad" : "wait"}>{status === "VERIFIED" ? tx("معتمد", "Verified") : status === "REJECTED" ? tx("مرفوض", "Declined") : tx("قيد المراجعة", "In review")}</Badge>;
}

export function Verification() {
  const { data, reload } = useLoad<Mine>("/verification");
  return <Loaded data={data} reload={reload}>{(mine) => <Forms mine={mine} reload={reload} />}</Loaded>;
}

function Forms({ mine, reload }: { mine: Mine; reload: () => Promise<void> }) {
  const tx = useText();
  const profile = useAction();
  const upload = useAction();
  const best = (type: string) => {
    const list = mine.documents.filter((row) => row.type === type);
    return list.find((row) => row.status === "VERIFIED") ?? list[0];
  };
  const steps = [
    [tx("الهوية", "Identity"), best("IDENTITY")?.status], [tx("الشهادات", "Certificates"), best("CERTIFICATE")?.status], [tx("الفيديو التعريفي", "Intro video"), mine.video?.status],
  ] as const;
  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void profile.run(async () => { await apiMutate("/tutor-settings", "PATCH", { headline: form.get("headline"), biography: form.get("biography") }); return tx("تم حفظ الملف.", "Profile saved."); });
  }
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    void upload.run(async () => {
      await apiUpload("/files", form.get("file") as File, { purpose: String(form.get("type")) });
      target.reset();
      await reload();
      return tx("تم رفع المستند للمراجعة.", "Document sent for review.");
    });
  }
  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <section className="grid gap-4 sm:grid-cols-3 xl:col-span-2">
        {steps.map(([name, status]) => (
          <div key={name} className="flex items-center justify-between gap-3 rounded-2xl bg-white p-5 shadow-sm"><strong>{name}</strong>{status ? <StatusBadge status={status} /> : <Badge>{tx("لم يُرفع", "Missing")}</Badge>}</div>
        ))}
      </section>
      <Panel title={tx("السيرة والملف", "Profile and CV")}>
        <form onSubmit={saveProfile}>
          <fieldset disabled={profile.busy} className="grid min-w-0 gap-4 font-bold">
            <label>{tx("عنوان الملف", "Headline")}<input className={field} name="headline" required minLength={5} maxLength={180} defaultValue={mine.profile.headline} /></label>
            <label>{tx("السيرة الذاتية: خبراتك ومؤهلاتك وأسلوبك", "About you: experience, qualifications, teaching style")}<textarea className={field} name="biography" rows={8} maxLength={5000} defaultValue={mine.profile.biography} /></label>
            {profile.status}
            <button className={primary}>{tx("حفظ الملف", "Save profile")}</button>
          </fieldset>
        </form>
        <p className="mt-4 text-sm text-ink/60">{tx("الفيديو التعريفي يُضاف من ", "Add your intro video in ")}<Link className="font-bold text-teal" href="/tutor/pricing">{tx("الأسعار والتخصصات", "Pricing and subjects")}</Link></p>
      </Panel>
      <Panel title={tx("مستندات التوثيق", "Verification documents")}>
        <form onSubmit={send} className="mb-5">
          <fieldset disabled={upload.busy} className="grid min-w-0 gap-4 font-bold">
            <label>{tx("نوع المستند", "Document type")}<select className={field} name="type"><option value="IDENTITY">{tx("هوية أو جواز سفر", "ID card or passport")}</option><option value="CERTIFICATE">{tx("شهادة أو مؤهل", "Certificate or degree")}</option></select></label>
            <label>{tx("PDF أو صورة، حتى 20 ميجابايت", "PDF or image, up to 20 MB")}<input className={field} name="file" type="file" required accept=".pdf,.png,.jpg,.jpeg,.webp" /></label>
            <p className="text-sm font-normal text-ink/60">{tx("المستند يراه أنت وإدارة المنصة فقط، ويُراجع يدويًا.", "Only you and the platform admins can see it. Review is manual.")}</p>
            {upload.status}
            <button className={primary}>{upload.busy ? tx("جارٍ الرفع…", "Uploading…") : tx("رفع للمراجعة", "Send for review")}</button>
          </fieldset>
        </form>
        {mine.documents.length ? (
          <ul className={rows}>
            {mine.documents.map((row) => (
              <Row key={row.id}>
                <div className="min-w-0"><a className="break-words font-bold text-teal" href={fileUrl(row.fileId)} target="_blank" rel="noopener noreferrer"><bdi>{row.name}</bdi></a><p className="text-sm text-ink/60">{row.type === "IDENTITY" ? tx("هوية", "Identity") : tx("شهادة", "Certificate")} · {formatDateTime(row.uploadedAt)}</p></div>
                <div className="flex items-center gap-2"><StatusBadge status={row.status} />
                  {row.status === "PENDING" && <button className={danger} disabled={upload.busy} onClick={() => upload.run(async () => { await apiMutate("/files/" + row.fileId, "DELETE"); await reload(); })}>{tx("حذف", "Delete")}</button>}
                </div>
              </Row>
            ))}
          </ul>
        ) : <Empty>{tx("لم ترفع أي مستند بعد.", "No documents yet.")}</Empty>}
      </Panel>
    </div>
  );
}

import { NotFoundException } from "@nestjs/common";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export const paymentFields = {
  priceMinor:true, currency:true,
  payments:{select:{status:true, provider:true, amountMinor:true, currency:true, capturedAt:true,
    refunds:{where:{status:"COMPLETED"},select:{id:true},take:1}}},
} as const;

type PaymentRecord = {
  priceMinor:number; currency:string;
  payments:{status:string;provider:string;amountMinor:number;currency:string;capturedAt:Date|null;refunds:{id:string}[]}[];
};

export function paid(b:PaymentRecord) {
  return b.priceMinor>0 && b.payments.some(p=>p.status==="CAPTURED" && p.capturedAt &&
    p.amountMinor===b.priceMinor && p.currency===b.currency && !p.refunds.length &&
    (process.env.NODE_ENV==="development" || !/mock|test|sandbox/i.test(p.provider)));
}

function key() {
  const value=process.env.LESSON_LINK_KEY;
  if(!value || !/^[a-f0-9]{64}$/i.test(value)) return null;
  return Buffer.from(value,"hex");
}

export function issueLink(id:string,userId:string,end:Date) {
  const secret=key();
  if(!secret) return null;
  const iv=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",secret,iv);
  cipher.setAAD(Buffer.from("lesson:v1:"+userId));
  const data=Buffer.concat([cipher.update(JSON.stringify([id,+end])),cipher.final()]);
  return "v1_"+Buffer.concat([iv,cipher.getAuthTag(),data]).toString("base64url");
}

export function readLink(token:string,userId:string) {
  try {
    const secret=key();
    if(!secret || !/^v1_[A-Za-z0-9_-]{40,200}$/.test(token)) throw new Error();
    const raw=Buffer.from(token.slice(3),"base64url");
    if(raw.toString("base64url")!==token.slice(3)) throw new Error();
    const decipher=createDecipheriv("aes-256-gcm",secret,raw.subarray(0,12));
    decipher.setAAD(Buffer.from("lesson:v1:"+userId));
    decipher.setAuthTag(raw.subarray(12,28));
    const [id,end]=JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)),decipher.final()]).toString());
    if(typeof id!=="string" || !Number.isSafeInteger(end) || end<=Date.now()) throw new Error();
    return id;
  } catch {throw new NotFoundException();}
}

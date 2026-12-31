/** Set these at build time. Until then the pages say that contact details are not published yet. */
export const OPERATOR = process.env.NEXT_PUBLIC_OPERATOR_NAME?.trim() || "";
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || "";
/** Keep in step with TERMS_VERSION in apps/api/src/auth/auth.service.ts. */
export const LEGAL_UPDATED = "2026-12-31";

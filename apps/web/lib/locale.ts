// Used in browser event handlers and API formatting where hooks cannot run.
export function localText(ar: string, en: string) {
  return typeof document !== "undefined" && document.documentElement.lang === "en" ? en : ar;
}

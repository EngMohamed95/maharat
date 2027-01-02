/** Hides phone numbers, links, email addresses and social handles until the student has a real booking with the tutor. */
const HIDDEN = "•••";
const APPS = "whats ?app|telegram|insta(?:gram)?|snap(?:chat)?|facebook|messenger|tik ?tok|viber|signal|discord|skype|zoom|واتس(?:اب| اب|آب)?|وتساب|تليجرام|تلي?غرام|تيليجرام|انستا(?:جرام|غرام)?|سناب(?: ?شات)?|فيس(?:بوك)?|ماسنجر|فايبر|ديسكورد|سكايب|زووم";

const DATE = /^(?:20\d\d([-/.])\d{1,2}\1\d{1,2}|\d{1,2}([-/.])\d{1,2}\2(?:20)?\d\d)(?:\s+\d{1,2})?$/;

export function maskContacts(text: string) {
  let masked = false;
  const hide = () => {
    masked = true;
    return HIDDEN;
  };
  // Arabic and Persian digits are matched as ordinary digits. Each is one character, so positions stay aligned.
  const latin = text.replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) & 15));
  let out = latin
    .replace(/[\p{L}\p{N}._%+-]+\s*(?:@|\(at\)|\[at\])\s*[\p{L}\p{N}-]+(?:\s*(?:\.|\(dot\)|\[dot\])\s*[\p{L}]{2,})+/giu, hide)
    .replace(/(?:https?:\/\/|www\.)\S+/gi, hide)
    .replace(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|me|io|co|app|link|info|gg|ly|eg|sa|ae|qa)\b(?:\/\S*)?/gi, hide)
    .replace(/(^|[^\p{L}\p{N}])@[\p{L}\p{N}_.]{3,}/gu, (_all, before: string) => before + hide())
    // Seven or more digits with only separators between them. Times and prices are shorter.
    .replace(/\+?\d(?:[\s().\-_*/]{0,3}\d){6,}/g, (match) => (DATE.test(match) ? match : hide()))
    .replace(new RegExp(`(?<![\\p{L}])(?:${APPS})(?![\\p{L}])`, "giu"), hide);
  if (!masked) out = text;
  return { text: out, masked };
}

import { localText } from "./locale";

const cities: Record<string, [string, string]> = {
  "Africa/Cairo": ["القاهرة", "Cairo"],
  "Asia/Riyadh": ["الرياض", "Riyadh"],
  "Asia/Dubai": ["دبي", "Dubai"],
  "Asia/Kuwait": ["الكويت", "Kuwait"],
  "Asia/Qatar": ["الدوحة", "Doha"],
  "Asia/Bahrain": ["المنامة", "Manama"],
  "Asia/Muscat": ["مسقط", "Muscat"],
  "Asia/Amman": ["عمّان", "Amman"],
  "Asia/Beirut": ["بيروت", "Beirut"],
  "Asia/Baghdad": ["بغداد", "Baghdad"],
  "Africa/Khartoum": ["الخرطوم", "Khartoum"],
  "Africa/Tripoli": ["طرابلس", "Tripoli"],
  "Africa/Tunis": ["تونس", "Tunis"],
  "Africa/Algiers": ["الجزائر", "Algiers"],
  "Africa/Casablanca": ["الدار البيضاء", "Casablanca"],
  "Europe/London": ["لندن", "London"],
  "Europe/Berlin": ["برلين", "Berlin"],
  "Europe/Istanbul": ["إسطنبول", "Istanbul"],
  "America/New_York": ["نيويورك", "New York"],
};

/** Every time on screen follows the viewer's device. Emails use the zone saved on the account. */
export const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Cairo";

export function zoneName(zone = deviceZone()) {
  const city = cities[zone];
  return city ? localText(...city) : zone.split("/").pop()!.replaceAll("_", " ");
}
export function zoneLabel() {
  return localText("بتوقيت جهازك · " + zoneName(), "Your local time · " + zoneName());
}
/** Common zones first, plus any others the account or device already uses. */
export function zoneOptions(...extra: string[]) {
  return Array.from(new Set([...Object.keys(cities), deviceZone(), ...extra])).filter(Boolean);
}

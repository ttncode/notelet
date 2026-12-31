// Notes on iPhone shows 24-hour times and day/month dates, whatever the browser's language.
const LOCALE = "en-GB";

const twoDigits = (number) => String(number).padStart(2, "0");

// Put together by hand: the list formats every note's date on each keystroke, and toLocaleString
// took most of that time.
export function formatRowDate(timestamp, now) {
  const date = new Date(timestamp);
  if (date.toDateString() === new Date(now).toDateString()) return `${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;
  return `${twoDigits(date.getDate())}/${twoDigits(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export const formatEditedDate = (timestamp) => new Date(timestamp).toLocaleString(LOCALE, { dateStyle: "long", timeStyle: "short", hourCycle: "h23" });

export const formatDayMonth = (utcTimestamp) => new Date(utcTimestamp).toLocaleDateString(LOCALE, { day: "2-digit", month: "2-digit", timeZone: "UTC" });

export const formatMonth = (month) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString(LOCALE, { month: "long", year: "numeric", timeZone: "UTC" });

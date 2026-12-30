import { intlLocale } from "./i18n";
import { localizedRelativeTime } from "./relative-time";

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR, WEEK = 7 * DAY;

/** How long a bot has been in its state, as "4 min", "3 hr" or "2 days"; null under a minute. */
export function stateDuration(ms: number, locale = intlLocale()): string | null {
  if (!(ms >= MINUTE)) return null;
  const [value, unit] = ms < HOUR ? [ms / MINUTE, "minute"] : ms < 2 * DAY ? [ms / HOUR, "hour"] : [ms / DAY, "day"];
  return new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "short", maximumFractionDigits: 0 }).format(Math.floor(value));
}

/** When something happened: relative within a week, else the date, with its year when that is not this year. */
export function mapWhen(at: number, now: number, locale = intlLocale()): string {
  if (now - at < WEEK) return localizedRelativeTime(at, locale, now);
  const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear();
  return new Date(at).toLocaleDateString(locale, { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
}

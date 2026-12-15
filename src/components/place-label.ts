import { activeLocale, t } from "@/lib/i18n";
import { localizedRelativeTime } from "@/lib/relative-time";
import { REACH_SHORT } from "@/lib/place-reach";
import { productName } from "@/lib/brand";
import { computerName, type RailPlace } from "@/lib/places";

/** A place's words for its tooltip and a screen reader: the place, and what it is doing now. A server of the person's
 * own that signed in with their account says so, whether it is online, and why there is nothing to open when it is only
 * reachable on its own network. */
export function placeLabel(place: RailPlace, now = Date.now()): string {
  if (place.settling !== undefined) return place.settling ? t("rail.settling", { name: computerName(place), bot: place.settling }) : t("rail.settlingAny", { name: computerName(place) });
  if (place.profile && place.background && place.attention) return t("rail.runningNeeds", { name: computerName(place) });
  if (place.profile && place.background) return t("rail.running", { name: computerName(place) });
  if (place.profile) return place.named ? t("rail.localPlace", { name: computerName(place) }) : t("rail.profile", { name: computerName(place) });
  const own = place.kind === "account" ? null : place.email ?? null;
  return [placeStatus(place, now), own, place.signIn && t("accounts.needsSignIn")].filter(Boolean).join(" · ");
}

export function placeStatus(place: RailPlace, now: number): string {
  const name = place.kind === "computer" ? computerName(place) : place.server ? t("rail.ownServer", { name: place.name }) : place.name;
  if (place.waiting) return t("rail.waiting", { name });
  if (place.progress !== undefined) return t("rail.settingUp", { name });
  if (place.attention) return t("rail.attention", { name });
  if (place.ended) return t("rail.ended", { name });
  const status = place.reach ? t("rail.reach", { name, state: t(REACH_SHORT[place.reach], { app: productName() }) })
    : place.offline
    ? place.lastSeenAt ? t("rail.lastSeen", { name, when: localizedRelativeTime(place.lastSeenAt, activeLocale(), now) }) : t("rail.offline", { name })
    : place.pairs ? t("rail.notConnected", { name }) : name;
  return [status, place.update && t("rail.update", place.update), place.ownNetwork && t("rail.ownNetwork")].filter(Boolean).join(" · ");
}

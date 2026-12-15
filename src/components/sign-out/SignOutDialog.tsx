import { t } from "@/lib/i18n";
import { api } from "@/state/store";
import { SignOutConfirm } from "../lazy-views";
import { useAccountSummary } from "../settings/account-summary";
import { useSettingsPlace } from "../settings/settings-place";

/** "Sign out of FreeRaven?" for this computer's sign-in or a browser's session, and the sign-out once confirmed. */
export function SignOutDialog({ choice, onClose }: { choice: "desktop" | "browser"; onClose: () => void }) {
  const place = useSettingsPlace();
  const summary = useAccountSummary();
  const browser = choice === "browser";
  return <SignOutConfirm browser={browser} here={browser ? place.name : t("rail.thisComputer")}
    cloud={!browser && summary.plan ? t("cloudSetup.myCloud") : null} onClose={onClose}
    onConfirm={() => browser
      ? api("/api/auth/logout", { method: "POST" }).finally(() => location.reload())
      : window.ogb?.cloudAccount?.signOut()} />;
}

import { useEffect, useState } from "react";
import { pageIsThisComputer } from "@/lib/companion-bridge";
import { signOutChoice, type SignOutChoice } from "@/lib/sign-out-choice";
import { useAccountSummary } from "../settings/account-summary";
import { useSessionState } from "../SidebarProfileMenu";

function useAccountsActive(): boolean {
  const bridge = window.ogb?.remoteClient?.active ? undefined : window.ogb?.accounts;
  const own = window.ogb?.app?.ownPage === true && Boolean(bridge);
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!own) return;
    const read = () => { void bridge!.list().then((view) => setActive(Boolean(view?.active))).catch(() => {}); };
    read();
    return bridge!.onChanged(read);
  }, [own, bridge]);
  return own && active;
}

/** The account menu's Sign out, as this page offers it. */
export function useSignOutChoice(): SignOutChoice {
  const session = useSessionState();
  const summary = useAccountSummary();
  const accountsActive = useAccountsActive();
  const desktop = Boolean(window.ogb);
  return signOutChoice({ accountsActive, desktop, remote: window.ogb?.remoteClient?.active === true, browserSession: session?.kind === "session",
    cloudAccount: Boolean(window.ogb?.cloudAccount), signedIn: summary.signedIn === true, here: pageIsThisComputer(), canOpenComputer: Boolean(window.ogb?.rail?.openComputer) });
}

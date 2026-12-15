/** Which Sign out this page offers: the account in use among those kept on this device (`accounts`), this computer's
 * sign-in (`desktop`), a browser's session (`browser`), or the way to This computer, where a place's page in the desktop
 * window signs out (`elsewhere`); null for none here. */
export type SignOutChoice = "accounts" | "desktop" | "browser" | "elsewhere" | null;

export interface SignOutFacts {
  accountsActive: boolean;
  desktop: boolean;
  remote: boolean;
  browserSession: boolean;
  cloudAccount: boolean;
  signedIn: boolean;
  here: boolean;
  canOpenComputer: boolean;
}

export function signOutChoice(facts: SignOutFacts): SignOutChoice {
  if (facts.accountsActive) return "accounts";
  if (!facts.desktop && facts.browserSession) return "browser";
  if (facts.desktop && !facts.remote && facts.cloudAccount && facts.signedIn) return "desktop";
  if (facts.desktop && !facts.remote && !facts.here && !facts.cloudAccount && facts.signedIn && facts.canOpenComputer) return "elsewhere";
  return null;
}

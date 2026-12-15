import { signOutAccount } from "../AccountMenu";

/** The account menu's Sign out for the account in use among those kept on this device: what to say when it didn't go through. */
export async function signOutActiveAccount(): Promise<string | null> {
  const view = await window.ogb?.accounts?.list().catch(() => null);
  const active = view?.active;
  return active ? (await signOutAccount(active.id)).note : null;
}

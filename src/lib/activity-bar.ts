export type ActivityId =
  | "bullpen" | "team-map" | "library" | "cli" | "ai" | "botLibrary" | "builder"
  | "automations" | "skills" | "skill-burgers" | "apps" | "vscode" | "keychain" | "work" | "files"
  | "published-apps" | "team-files" | "inbox" | "announcements" | "settings" | "extensions" | "account"
  | `web-panel:${string}`;

export interface ActivityContext {
  advanced: boolean;
  skillBurger: boolean;
  team: boolean;
  files: boolean;
  inbox: boolean;
  webPanels: readonly { id: string }[];
}

/** The bar, as runs of icons: a thin divider sits between runs. */
export type ActivityRun = ActivityId[];

/** The bar's icons in runs (chat and map, libraries, bot tools, office tools), with Inbox, Settings, Extensions and the account
 * in a run of their own at the foot. Every place the sidebar's tools list opens is one icon; nothing hides in a flyout. */
export function activityLayout(context: ActivityContext): { top: ActivityRun[]; bottom: ActivityRun } {
  const web: ActivityId[] = context.advanced ? context.webPanels.map((panel) => `web-panel:${panel.id}` as const) : [];
  const runs: ActivityRun[] = [
    ["bullpen", "team-map"],
    ["library", "cli", "ai"],
    ["botLibrary", "builder", "automations", "skills", ...(context.advanced && context.skillBurger ? ["skill-burgers" as const] : []), "apps", "vscode", "keychain"],
    ["work", ...(context.files ? ["files" as const] : []), "published-apps", ...(context.team ? ["team-files" as const] : []), "announcements", ...web],
  ];
  return {
    top: runs.filter((run) => run.length > 0),
    bottom: [...(context.inbox ? ["inbox" as const] : []), "settings", "extensions", "account"],
  };
}

/** Every place the bar reaches, in order. */
export function activityIds(runs: readonly ActivityRun[]): ActivityId[] {
  return runs.flat();
}

export interface ActivityScreen {
  /** The first-run wizard or welcome flow is on screen. */
  welcome: boolean;
  /** A Cloud welcome, intent or sign-in screen stands in place of the office. */
  firstRun: boolean;
  /** A calendar focus view takes the whole window. */
  calendarFocus: boolean;
  /** The Cloud add sheet is open. */
  cloudAdd: boolean;
}

/** The bar belongs to an office that is up and running; every set-up, sign-in and buy screen goes without it. */
export function activityBarShown(screen: ActivityScreen): boolean {
  return !screen.welcome && !screen.firstRun && !screen.calendarFocus && !screen.cloudAdd;
}

/** Roving focus inside the bar: the next icon index for an arrow, Home or End key, or null for any other key. */
export function nextActivityIndex(key: string, current: number, count: number): number | null {
  if (count === 0) return null;
  switch (key) {
    case "ArrowDown": return (current + 1) % count;
    case "ArrowUp": return (current - 1 + count) % count;
    case "Home": return 0;
    case "End": return count - 1;
    default: return null;
  }
}

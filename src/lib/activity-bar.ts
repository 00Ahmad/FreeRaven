export type ActivityId =
  | "bullpen" | "team-map" | "library" | "cli" | "ai" | "botLibrary" | "builder"
  | "automations" | "skills" | "skill-burgers" | "apps" | "vscode" | "keychain" | "work" | "files"
  | "published-apps" | "team-files" | "inbox" | "announcements" | "settings"
  | `web-panel:${string}`;

export interface ActivityContext {
  advanced: boolean;
  skillBurger: boolean;
  team: boolean;
  files: boolean;
  inbox: boolean;
  webPanels: readonly { id: string }[];
}

export type ActivityGroupId = "bots" | "tools" | "workspace";

export interface ActivitySection {
  /** Locale key of the small heading over this run of rows; none for a lone run. */
  label?: "activityBar.section.connect" | "activityBar.section.build" | "activityBar.section.develop" | "activityBar.section.work" | "activityBar.section.updates" | "activityBar.section.web";
  ids: ActivityId[];
}

/** One slot on the bar: a place itself, or a group whose button opens a flyout of labelled sections. */
export type ActivityEntry =
  | { kind: "item"; id: ActivityId }
  | { kind: "group"; id: ActivityGroupId; sections: ActivitySection[] };

const item = (id: ActivityId): ActivityEntry => ({ kind: "item", id });

/** The bar's slots. Five core places sit on the bar itself; everything else the sidebar's tools list opens is one click further,
 * in a group's flyout, under a heading. Inbox and Settings are pinned at the bottom. */
export function activityLayout(context: ActivityContext): { top: ActivityEntry[]; bottom: ActivityEntry[] } {
  const build: ActivityId[] = ["skills", ...(context.advanced && context.skillBurger ? ["skill-burgers" as const] : []), "apps"];
  const work: ActivityId[] = ["work", ...(context.files ? ["files" as const] : []), "published-apps", ...(context.team ? ["team-files" as const] : [])];
  const web: ActivityId[] = context.advanced ? context.webPanels.map((panel) => `web-panel:${panel.id}` as const) : [];
  const sections = (list: ActivitySection[]) => list.filter((each) => each.ids.length > 0);
  return {
    top: [
      item("bullpen"),
      item("team-map"),
      { kind: "group", id: "bots", sections: [{ ids: ["botLibrary", "builder"] }] },
      { kind: "group", id: "tools", sections: sections([
        { label: "activityBar.section.connect", ids: ["library", "cli", "ai"] },
        { label: "activityBar.section.build", ids: build },
        { label: "activityBar.section.develop", ids: ["vscode", "keychain"] },
      ]) },
      item("automations"),
      { kind: "group", id: "workspace", sections: sections([
        { label: "activityBar.section.work", ids: work },
        { label: "activityBar.section.updates", ids: ["announcements"] },
        { label: "activityBar.section.web", ids: web },
      ]) },
    ],
    bottom: [...(context.inbox ? [item("inbox")] : []), item("settings")],
  };
}

/** Every place the bar reaches, in order, whether directly or through a group. */
export function activityIds(entries: readonly ActivityEntry[]): ActivityId[] {
  return entries.flatMap((entry) => (entry.kind === "item" ? [entry.id] : entry.sections.flatMap((section) => section.ids)));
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

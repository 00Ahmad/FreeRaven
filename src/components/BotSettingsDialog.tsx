import { useEffect, useRef, useState, type ComponentProps } from "react";

import { type Bot } from "@/state/store";
import { BOT_SECTIONS, appSearchPhase, searchEmptyText, sectionLabel, sectionMatches } from "./bot-settings/sections";
import { useBotApps } from "./bot-settings/useBotApps";
import { useBotSettingsDerived } from "./bot-settings/useBotSettingsDerived";
import { OverviewSection } from "./bot-settings/OverviewSection";
import { IdentitySection } from "./bot-settings/IdentitySection";
import { SlackSection } from "./bot-settings/SlackSection";
import { useSlackManagementUrl } from "./bot-settings/useSlackManagement";
import { SoulSection } from "./bot-settings/SoulSection";
import { SkillsSection } from "./bot-settings/SkillsSection";
import { MemorySection } from "./bot-settings/MemorySection";
import { RoutinesSection } from "./bot-settings/RoutinesSection";
import { AccessSection } from "./bot-settings/AccessSection";
import { ModelSection } from "./bot-settings/ModelSection";
import { PermissionsSection } from "./bot-settings/PermissionsSection";
import { VoiceSection } from "./bot-settings/VoiceSection";
import { HistorySection } from "./bot-settings/HistorySection";
import { UsageSection } from "./bot-settings/UsageSection";
import { useShowsBotVault, VaultSettings } from "./VaultSettings";
import { VisibilitySection } from "./bot-settings/VisibilitySection";
import { t } from "@/lib/i18n";
import { useAdvancedMode } from "@/lib/interface-mode";
import { BotPanel } from "./bot-panel/PanelShell";
import type { AdvancedSections } from "./bot-panel/AdvancedGroup";
import { LibraryTab } from "./bot-panel/LibraryTab";
import { BOT_PANEL_ID, sidePanelCls, useSidePanelLeave } from "./bot-panel/side-panel";
import { HistoryRollbackDialog, useBotHistory, useBotOverview } from "./bot-settings/useBotOverview";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { useTeamName } from "./bot-access/ShareBotButton";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";

/** The avatar moves with every turn of the bot, so only this section follows its motion. */
function MovingIdentitySection(props: Omit<ComponentProps<typeof IdentitySection>, "mascotMotion">) {
  const mascotMotion = useStoreSelector((state) => state.mascotMotion?.botId === props.bot.id ? state.mascotMotion : null);
  return <IdentitySection {...props} mascotMotion={mascotMotion} />;
}

export function BotSettingsDialog({ bot, overlay = false }: {
  bot: Bot;
  overlay?: boolean;
}) {
  const state = useStoreSelector((s) => ({ botSettingsExpandAccordion: s.botSettingsExpandAccordion, botSettingsExpandRemembered: s.botSettingsExpandRemembered, botSettingsSection: s.botSettingsSection, routineRuns: s.routineRuns }), sameFields), dispatch = useStoreDispatch();
  const section = state.botSettingsSection;
  const derived = useBotSettingsDerived(bot);
  const dialogRef = useRef<HTMLElement | null>(null);
  useSidePanelLeave(dialogRef);
  const [query, setQuery] = useState("");
  const collapsed = !state.botSettingsExpandAccordion;
  const q = query.trim().toLowerCase();
  const advanced = useAdvancedMode();
  const simpleView = !advanced;
  const linkedSection = !collapsed && !state.botSettingsExpandRemembered ? section : null;
  const slackUrl = useSlackManagementUrl(bot.id);
  const ownerOrAdmin = useOwnerOrAdmin();
  const teamName = useTeamName();
  const showsVault = useShowsBotVault();
  const sections = BOT_SECTIONS
    .filter((entry) => entry.id !== "slack" || slackUrl !== null)
    .filter((entry) => entry.id !== "visibility" || (!window.ogb && ownerOrAdmin === true && !teamName))
    .filter((entry) => entry.id !== "vault" || showsVault);
  // Connected apps load only once the person searches; their names find the Access section.
  const searchApps = useBotApps(bot, q !== "");
  const appNames = searchApps.apps.flatMap((app) => [app.label, app.slug]);
  const visibleSections = sections.filter((entry) => sectionMatches(entry, q, appNames));

  const { overview, overviewError, prompt, promptError } = useBotOverview(bot, {
    overview: section === "overview" && !simpleView,
    prompt: section === "overview" && !simpleView,
  });
  const history = useBotHistory(bot, section === "history" && !simpleView);

  useEffect(() => {
    if (collapsed) return;
    if (q) { setQuery(""); return; }
    dialogRef.current?.querySelector(`[data-bot-settings-section="${section}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [collapsed, section, q]);

  useEffect(() => {
    setQuery("");
  }, [bot.id]);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    dialog?.focus();

    const onKey = (event: KeyboardEvent) => {
      const nested = dialog?.querySelector<HTMLElement>('[role="dialog"], [role="alertdialog"]');
      if (nested && nested.getClientRects().length > 0) return;
      // BotInstructionsDialog portals to document.body: a key pressed with focus outside this dialog is not ours.
      if (dialog && event.target instanceof Node && !dialog.contains(event.target)) return;
      // A popover or field inside that already handled this Escape keeps the panel open.
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        dispatch({ type: "toggleSettings", open: false });
      }
    };

    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previousFocus?.focus();
    };
  }, [dispatch]);

  const renderSectionBody = (id: (typeof BOT_SECTIONS)[number]["id"]) => {
    switch (id) {
      case "overview":
        return overview === null && overviewError ? (
          <div className="rounded-xl bg-card p-4 text-[13px] text-ink-secondary">{t("botSettings.overviewFailed")}</div>
        ) : (
          <OverviewSection
            overview={overview}
            refreshError={overview !== null && overviewError}
            prompt={prompt}
            promptError={promptError}
            onOpen={(target) => dispatch({ type: "toggleSettings", open: true, section: target })}
            onSetup={derived.canCoordinate && !bot.busy ? () => {
              dispatch({ type: "toggleSettings", open: false });
              dispatch({ type: "send", botId: bot.id, text: "/setup", threadId: bot.threadId });
            } : undefined}
          />
        );
      case "identity":
        return (
          <MovingIdentitySection
            bot={bot}
            patch={derived.patch}
            activeState={derived.activeState}
          />
        );
      case "soul":
        return <SoulSection bot={bot} patch={derived.patch} />;
      case "slack":
        return slackUrl ? <SlackSection managementUrl={slackUrl} /> : null;
      case "skills":
        return <SkillsSection key={bot.id} bot={bot} />;
      case "memory":
        return (
          <MemorySection
            key={bot.id}
            bot={bot}
            active={!collapsed && section === "memory"}
            onToggle={(enabled) => derived.patch({ memoryEnabled: enabled })}
          />
        );
      case "library":
        return <LibraryTab bot={bot} />;
      case "routines":
        return <RoutinesSection bot={bot} routines={derived.botRoutines} runs={state.routineRuns} />;
      case "access":
        return <AccessSection bot={bot} derived={derived} />;
      case "vault":
        return <VaultSettings key={bot.id} botId={bot.id} />;
      case "model":
        return <ModelSection bot={bot} />;
      case "permissions":
        return <PermissionsSection bot={bot} derived={derived} />;
      case "voice":
        return <VoiceSection bot={bot} derived={derived} />;
      case "visibility":
        return <VisibilitySection bot={bot} />;
      case "history":
        return history.rows === null && history.error ? (
          <div className="rounded-xl bg-card p-4 text-[13px] text-ink-secondary">{t("botSettings.historyFailed")}</div>
        ) : (
          <HistorySection
            bot={bot}
            rows={history.rows}
            refreshError={history.rows !== null && history.error}
            onRollback={history.requestRollback}
            rollingBack={history.rollingBack || !history.revision}
          />
        );
      case "usage":
        return <UsageSection bot={bot} />;
      default:
        return null;
    }
  };

  const matched = new Set(visibleSections.map((entry) => entry.id));
  const advancedSections: AdvancedSections | null = advanced ? {
    entries: sections.map((entry) => ({ id: entry.id, label: sectionLabel(entry), icon: entry.icon })),
    matched,
    query,
    onQuery: (next) => {
      setQuery(next);
      dispatch({ type: "toggleSettings", open: true });
    },
    emptyText: q && visibleSections.length === 0 ? searchEmptyText(query.trim(), appSearchPhase(searchApps)) : null,
    open: !collapsed && sections.some((entry) => entry.id === section) ? section : null,
    onOpen: (id) => dispatch({ type: "toggleSettings", open: true, section: id }),
    onBack: () => dispatch({ type: "toggleSettings", open: true }),
    render: renderSectionBody,
  } : null;

  return (
    <>
      <aside
        ref={dialogRef}
        id={BOT_PANEL_ID}
        role="dialog"
        aria-labelledby="bot-settings-title"
        tabIndex={-1}
        className={sidePanelCls(overlay, "bot")}
      >
        <BotPanel
          key={bot.id}
          bot={bot}
          derived={derived}
          linkedSection={advanced ? null : linkedSection}
          advanced={advancedSections}
          onClose={() => dispatch({ type: "toggleSettings", open: false })}
        />
      </aside>
      <HistoryRollbackDialog history={history} returnFocusRef={dialogRef} />
    </>
  );
}

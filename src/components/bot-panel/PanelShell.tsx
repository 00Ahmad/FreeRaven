import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { X } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { Bot, BotSettingsSection } from "@/state/store";
import { useCaptionChrome } from "../DesktopCapabilities";
import type { useBotSettingsDerived } from "../bot-settings/useBotSettingsDerived";
import { AllBotsButton } from "./AllBotsLibrary";
import { AdvancedSearch, AdvancedSectionRows, type AdvancedSections } from "./AdvancedGroup";
import { AvatarEditorCard } from "./AvatarEditorCard";
import { DetailsTab } from "./DetailsTab";
import { LibraryTab } from "./LibraryTab";
import { NewThreadButton } from "./Conversations";
import { PAGES, type PanelTarget, type SettingPopupId, type SimplePageId } from "./page-registry";
import { PageBody, pageSurfaceCls } from "./pages";
import { QuickActions } from "./QuickActions";
import { SettingsPage } from "./SettingsPage";
import { linkTarget, usePanelLink, type PanelLink } from "./panel-link";
import { PanelHero } from "./PanelHero";
import { NewRoutineButton } from "./Routines";
import { headerIconButtonCls, ListHeading, PageHeader, PageIntro, roundButtonCls } from "./rows";

// A focused element that unmounts leaves focus on the body (HTML focus fixup), where the panel never sees Escape.
function useFocusKeptInPanel(rootRef: RefObject<HTMLDivElement | null>, view: string | null) {
  const shown = useRef(view);
  useEffect(() => {
    if (shown.current === view) return;
    shown.current = view;
    const root = rootRef.current;
    if (!root || root.contains(document.activeElement)) return;
    root.querySelector<HTMLElement>(view === null ? "[data-panel-close]" : "[data-panel-back]")?.focus();
  }, [view, rootRef]);
}

/** What fills the panel: a drill-in page, a setting or an Advanced section open on the card, or null for the card. */
function panelView(page: SimplePageId | null, popup: SettingPopupId | null, section: BotSettingsSection | null): string | null {
  return page ?? (popup ? `setting:${popup}` : section ? `section:${section}` : null);
}

function initialTarget(section: BotSettingsSection | null, link: PanelLink | null): PanelTarget {
  return section ? linkTarget(section, link) : { tab: "details" };
}

/** The card itself is the old Activity tab and the gear's Settings page in one: a link to either lands on it, at its place. */
function cardPage(target: PanelTarget): SimplePageId | null {
  return target.page && target.page !== "settings" ? target.page : null;
}

function cardAnchor(target: PanelTarget): string | null {
  return target.anchor ?? (target.tab === "library" ? "library" : null);
}

export function BotPanel({ bot, derived, linkedSection, onClose, advanced = null }: {
  bot: Bot;
  derived: ReturnType<typeof useBotSettingsDerived>;
  linkedSection: BotSettingsSection | null;
  onClose: () => void;
  /** Advanced mode's own sections, listed in the card and opened in its place */
  advanced?: AdvancedSections | null;
}) {
  const { dragProps } = useCaptionChrome();
  const link = usePanelLink();
  const [stack, setStack] = useState<SimplePageId[]>(() => {
    const page = cardPage(initialTarget(linkedSection, link));
    return page ? [page] : [];
  });
  const [anchor, setAnchor] = useState<string | null>(() => cardAnchor(initialTarget(linkedSection, link)));
  const [editorOpen, setEditorOpen] = useState(false);
  const [popup, setPopup] = useState<SettingPopupId | null>(() => initialTarget(linkedSection, link).popup ?? null);
  const [addingRoutine, setAddingRoutine] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const page = stack.at(-1) ?? null;
  useFocusKeptInPanel(rootRef, panelView(page, popup, advanced?.open ?? null));

  const scrollTop = () => bodyRef.current?.scrollTo({ top: 0 });
  const cardScroll = useRef(0);
  const showSetting = (next: SettingPopupId | null) => {
    if (next !== null && popup === null) cardScroll.current = bodyRef.current?.scrollTop ?? 0;
    setPopup(next);
    if (next !== null) { scrollTop(); return; }
    requestAnimationFrame(() => bodyRef.current?.scrollTo({ top: cardScroll.current }));
  };
  const go = (target: PanelTarget) => {
    const page = cardPage(target);
    setStack(page ? [page] : []);
    setAnchor(cardAnchor(target));
    setEditorOpen(false);
    setPopup(target.popup ?? null);
    setAddingRoutine(false);
    scrollTop();
  };
  const openPage = (next: SimplePageId) => {
    setStack((current) => [...current, next]);
    setEditorOpen(false);
    setAddingRoutine(false);
    scrollTop();
  };
  const closeEditor = () => {
    setEditorOpen(false);
    // The card held focus: hand it back to the avatar that opened it, before the card goes, not to the page body.
    editorRef.current?.querySelector<HTMLElement>("[data-panel-avatar]")?.focus();
  };
  const back = () => {
    setStack((current) => current.slice(0, -1));
    setAddingRoutine(false);
    scrollTop();
  };

  // A new link re-runs this even when it names the section already linked, so a repeated link lands there again.
  useEffect(() => {
    if (linkedSection) go(linkTarget(linkedSection, link));
  }, [linkedSection, link]);

  useEffect(() => {
    if (!anchor) return;
    bodyRef.current?.querySelector(`[data-panel-card="${anchor}"]`)?.scrollIntoView({ block: "start" });
    setAnchor(null);
  }, [anchor, page]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    const target = event.target as Partial<Element> | null;
    const inDialog = typeof target?.closest === "function" ? target.closest('[role="dialog"], [role="alertdialog"]') : null;
    // A dialog of its own (one this panel opened, perhaps portaled) owns its Escape; the settings dialog this panel
    // sits in, and the avatar editor, do not.
    const ownDialog = inDialog && !inDialog.contains(event.currentTarget) && inDialog !== editorRef.current && !editorRef.current?.contains(inDialog);
    if (ownDialog) return;
    if (editorOpen) closeEditor();
    else if (stack.length > 0) back();
    else if (advanced?.open) advanced.onBack();
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  const advancedEntry = advanced?.open ? advanced.entries.find((entry) => entry.id === advanced.open) ?? null : null;
  const searching = Boolean(advanced?.query.trim());
  const backLabel = stack.length > 1 ? t(PAGES[stack[stack.length - 2]!].title, { name: bot.name }) : bot.name;

  return (
    <div ref={rootRef} className="flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown}>
      <div {...dragProps} className="flex h-[50px] shrink-0 items-start justify-start gap-2.5 px-[13px] pt-[13px]">
        {page === null && advancedEntry ? (
          <PageHeader back={bot.name} title={advancedEntry.label} onBack={advanced!.onBack} />
        ) : page === null ? <>
          {/* The first page closes from its top end, the familiar corner; inner pages go back from their start instead. */}
          <button type="button" data-panel-close onClick={onClose} aria-label={t("botSettings.simple.close")} title={t("botSettings.simple.close")} className={cn(roundButtonCls, "ms-auto")}>
            <X size={16} aria-hidden="true" className="pointer-events-none" />
          </button>
        </> : (
          <PageHeader
            back={backLabel}
            title={t(PAGES[page].title, { name: bot.name })}
            onBack={back}
            action={<>
              {page === "threads" && <NewThreadButton bot={bot} className={headerIconButtonCls} iconSize={16} />}
              {page === "routines" && <NewRoutineButton onClick={() => setAddingRoutine(true)} />}
            </>}
          />
        )}
      </div>

      <div ref={bodyRef} className="@container relative min-h-0 flex-1 overflow-y-auto px-4 pb-7">
        {advanced && <div key={bot.id} hidden={advanced.open !== "memory" || page !== null}>{advanced.render("memory")}</div>}
        {page === null && (advancedEntry || popup !== null) && <span id="bot-settings-title" className="sr-only">{bot.name}</span>}
        {page === null && advancedEntry ? (
          advancedEntry.id === "memory" ? null : <div key={`${bot.id}:${advancedEntry.id}`} data-bot-settings-section={advancedEntry.id} className="pt-1.5">{advanced!.render(advancedEntry.id)}</div>
        ) : page === null ? (
          <>
            {popup === null && <>
            <div className="relative mt-3.5" ref={editorRef}>
              <PanelHero
                bot={bot}
                activeState={derived.activeState}
                patch={derived.patch}
                editorOpen={editorOpen}
                onToggleEditor={() => setEditorOpen((open) => !open)}
              />
              {editorOpen && (
                <>
                  <div className="fixed inset-0 z-20" aria-hidden="true" data-panel-scrim onClick={closeEditor} />
                  <AvatarEditorCard bot={bot} activeState={derived.activeState} onPatch={derived.patch} onClose={closeEditor} />
                </>
              )}
            </div>
            <QuickActions bot={bot} onClose={onClose} />
            {advanced && <AdvancedSearch query={advanced.query} onQuery={advanced.onQuery} onClose={onClose} />}
            </>}
            {searching ? <div className="mt-5"><AdvancedSectionRows sections={advanced!} /></div> : <div data-panel-card-view="" className={popup === null ? "mt-5" : "mt-1"}>
              <SettingsPage
                bot={bot}
                derived={derived}
                inPlace
                renderPage={(shown) => <PageBody page={shown} bot={bot} derived={derived} />}
                popup={popup}
                onPopup={showSetting}
                beforeManage={<>
                  <section data-panel-card="activity" aria-label={t("botPanel.tab.activity")}>
                    <ListHeading>{t("botPanel.tab.activity")}</ListHeading>
                    <DetailsTab bot={bot} derived={derived} onOpen={openPage} />
                  </section>
                  <section data-panel-card="library" aria-label={t("botPanel.tab.library")}>
                    <ListHeading>{t("botPanel.tab.library")}</ListHeading>
                    <AllBotsButton />
                    <LibraryTab bot={bot} />
                  </section>
                  {advanced && <AdvancedSectionRows sections={advanced} />}
                </>}
              />
            </div>}
          </>
        ) : (
          <div data-panel-page-view={page}>
            <span id="bot-settings-title" className="sr-only">{bot.name}</span>
            {PAGES[page].intro && <PageIntro>{t(PAGES[page].intro, { name: bot.name })}</PageIntro>}
            <div className={cn("pt-1.5", pageSurfaceCls)}>
              <PageBody
                page={page}
                bot={bot}
                derived={derived}
                popup={popup}
                onPopup={setPopup}
                addingRoutine={addingRoutine}
                onAddingRoutine={setAddingRoutine}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

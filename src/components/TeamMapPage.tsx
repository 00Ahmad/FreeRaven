import { isPlaceId } from "@/lib/place-chat";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Box, ListTodo, Monitor, Network, Plus, Users, UsersRound, X } from "lucide-react";

import { api, formatTime, openBot, openThread, type Bot } from "@/state/store";
import { useStoreRef } from "@/state/store-ref";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import {
  EMPTY_TEAM_MAP_SNAPSHOT,
  buildTeamMapEdges,
  buildTeamMapSections,
  teamMapBotCount,
  teamMapTaskByBot,
  type TeamMapEdge,
  type TeamMapSnapshot,
} from "@/lib/team-map";
import { cn } from "@/lib/cn";
import { useShowThreads } from "@/lib/thread-preferences";
import { useCaptionChrome } from "@/components/DesktopCapabilities";
import { placeOffered } from "@/lib/place";
import { TeamCanvas } from "./TeamCanvas";
import { SectionContextDialog } from "./SectionContextDialog";
import { PlaceMark } from "./PlaceMark";
import { useSettingsPlace } from "./settings/settings-place";
import { useDepartmentManageCheck, useDepartmentOpenCheck } from "@/lib/use-department-lead";
import { openDepartmentRoom } from "./DefaultGroupRow";
import { DepartmentInfoCard } from "./DepartmentInfoCard";
import { DepartmentDialogs, type DepartmentDialog } from "./DepartmentDialogs";
import type { DepartmentActions } from "./SidebarTeamMenu";
import { onTeamMap } from "@/state/team-side";
import { DepartmentDefaultsDialog } from "./DepartmentDefaultsDialog";
import { DepartmentPeopleDialog } from "./DepartmentPeopleDialog";
import { InterDepartmentDialog, REACH_LABEL } from "./InterDepartmentDialog";
import { stricterReach } from "../../shared/department-reach";
import { TeamDialog } from "./TeamDialog";
import { TeamMemoryDialog } from "./TeamMemoryDialog";
import { ConfirmDialog } from "./ConfirmDialog";
import { t } from "@/lib/i18n";
import { CanvasComputers } from "./CanvasComputers";
import { useMapComputers, useShowComputers } from "@/lib/map-computers";
import { useMapBrowsing } from "@/lib/map-browsing";
import { MapComposer } from "./MapComposer";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { openBotSettings } from "./bot-panel/panel-link";
import type { TeamComputer } from "../../shared/team-computer";

export function EdgeRow({ edge, bots }: { edge: TeamMapEdge; bots: Bot[] }) {
  const store = useStoreRef();
  const showThreads = useShowThreads();
  const source = bots.find((bot) => bot.id === edge.sourceBotId);
  const target = bots.find((bot) => bot.id === edge.targetBotId);
  if (!source || !target) return null;
  const live = edge.state !== "connected";
  return (
    <button
      onClick={() => {
        if (!edge.groupId && edge.threadId) openThread(store.dispatch, { botId: target.id, threadId: edge.threadId }, store.state(), showThreads);
        else if (edge.groupId) store.dispatch({ type: "select", id: edge.groupId });
        else openBot(store.dispatch, target, showThreads);
      }}
      className="flex w-full items-center gap-3 rounded-xl border border-hairline/40 bg-card px-3 py-2.5 text-left transition hover:bg-raised/50"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate text-[13px] font-medium text-ink">{source.name}</span>
        <ArrowRight size={13} className={cn("shrink-0", live ? "text-accent" : "text-ink-secondary")} />
        <span className="truncate text-[13px] font-medium text-ink">{target.name}</span>
      </div>
      {edge.reason && <span className="max-w-[220px] truncate text-[12px] text-ink-secondary">{edge.reason}</span>}
      <span
        className={cn(
          "rounded-full px-2 py-0.5 text-[11px] font-medium",
          edge.state === "running"
            ? "bg-success/15 text-success"
            : edge.state === "queued"
              ? "bg-warning/15 text-warning"
              : "bg-control text-ink-secondary",
        )}
      >
      {edge.state === "running" ? t("canvas.edge.working") : edge.state === "queued" ? t("canvas.edge.queued") : edge.lastAt ? formatTime(edge.lastAt) : t("canvas.edge.connected")}
      </span>
    </button>
  );
}

/** How long a card acknowledges a message sent from the map; its border fades within this. */
const SENT_HIGHLIGHT_MS = 1_400;

export function TeamMapPage() {
  const dispatch = useStoreDispatch();
  const state = useStoreSelector((store) => ({
    departmentMeta: store.departmentMeta,
    config: store.config,
    bots: store.bots,
    sections: store.sections,
    groups: store.groups,
    selectedId: store.selectedId,
    settingsOpen: store.settingsOpen,
  }), sameFields);
  const { dragProps } = useCaptionChrome();
  const remoteClient = window.ogb?.remoteClient?.active === true;
  const admin = useOwnerOrAdmin(), canManageSection = useDepartmentManageCheck();
  const [snapshot, setSnapshot] = useState<TeamMapSnapshot>(EMPTY_TEAM_MAP_SNAPSHOT);
  const [error, setError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [contextEditor, setContextEditor] = useState<{ section: string; label: string } | null>(null);
  const [memoryEditor, setMemoryEditor] = useState<{ section: string; label: string } | null>(null);
  const [teamEditor, setTeamEditor] = useState<{ section?: string; rename?: boolean } | null>(null);
  const [peopleEditor, setPeopleEditor] = useState<string | null>(null);
  const [defaultsEditor, setDefaultsEditor] = useState<string | null>(null);
  const [coordinationOpen, setCoordinationOpen] = useState(false);
  const reach = stricterReach(state.departmentMeta.coordination.reach, state.departmentMeta.ruleFloor), coordinationSet = reach !== "open" || state.departmentMeta.coordination.enabled;
  const mapCoordination = useMemo(() => ({ ...state.departmentMeta.coordination, reach }), [state.departmentMeta.coordination, reach]);
  const [deletingTeam, setDeletingTeam] = useState<string | null>(null);
  const [departmentInfo, setDepartmentInfo] = useState<{ key: string; name: string } | null>(null);
  const [departmentDialog, setDepartmentDialog] = useState<DepartmentDialog | null>(null);
  const canOpenDepartment = useDepartmentOpenCheck();
  const departmentActions = ({ key, name }: { key: string; name: string }): DepartmentActions => {
    const close = () => setDepartmentInfo(null);
    const manage = !remoteClient && admin !== false;
    const lead = manage || (!remoteClient && Boolean(key) && canManageSection(key));
    return {
      department: key || undefined,
      onRead: close,
      onAddBots: lead ? () => { close(); setTeamEditor({ section: key }); } : undefined,
      addBotsLabel: t("team.moveTo", { name }),
      onManagePeople: lead && key ? () => { close(); setPeopleEditor(key); } : undefined,
      onDefaults: lead && key ? () => { close(); setDefaultsEditor(key); } : undefined,
      onInstructions: lead ? () => { close(); setContextEditor({ section: key, label: name }); } : undefined,
      onMemory: manage ? () => { close(); setMemoryEditor({ section: key, label: name }); } : undefined,
      onRename: manage && key ? () => { close(); setTeamEditor({ section: key, rename: true }); } : undefined,
      onDelete: manage && key ? () => { close(); setDeletingTeam(key); } : undefined,
      onGroupChat: !remoteClient && key && canOpenDepartment(key) ? () => { close(); void openDepartmentRoom(dispatch, key, state.groups); } : undefined,
      onShare: manage && key ? () => { close(); setDepartmentDialog({ kind: "template", section: key }); } : undefined,
      onSetForAll: !remoteClient && admin === true && key ? () => { close(); setDepartmentDialog({ kind: "settings", section: key }); } : undefined,
    };
  };
  const [computersOpen, setComputersOpen] = useState(false);
  const [createComputerRequest, setCreateComputerRequest] = useState(0);
  const [computers, setComputers] = useState<TeamComputer[]>([]);
  const [computerDrop, setComputerDrop] = useState<{ id: string; section: string } | null>(null);
  const clearComputerDrop = useCallback(() => setComputerDrop(null), []);
  const [pendingMove, setPendingMove] = useState<{ bot: Bot; destination: string; resolve: (moved: boolean) => void } | null>(null);
  const pendingMoveRef = useRef(pendingMove);
  pendingMoveRef.current = pendingMove;
  useEffect(() => () => pendingMoveRef.current?.resolve(false), []);
  // On a Team Cloud the map is the team's: a bot nobody else can use (a person's own, one not shared yet) stays under "Just me".
  const teamCloud = Boolean(state.config?.team);
  const bots = useMemo(() => state.bots.filter((bot) => !bot.hidden && !isPlaceId(bot.id) && onTeamMap(bot, teamCloud)), [state.bots, teamCloud]);
  const sections = useMemo(() => {
    const names = [...new Set([...(state.sections ?? []), ...state.groups.flatMap((group) => group.section ? [group.section] : [])])];
    const order = (key: string) => key === "" ? -1 : names.includes(key) ? names.indexOf(key) : names.length;
    return buildTeamMapSections(bots, names).sort((a, b) => order(a.key) - order(b.key));
  }, [bots, state.sections, state.groups]);
  const edges = useMemo(() => buildTeamMapEdges(bots, snapshot), [bots, snapshot]);
  const tasks = useMemo(() => teamMapTaskByBot(snapshot), [snapshot]);
  const anyComputer = bots.some((bot) => bot.computer === "cloud" && bot.cloudBackend !== "vps") || computers.some((computer) => computer.section !== null);
  const { show: showComputers, loaded: computersChoiceLoaded, choose: setShowComputers } = useShowComputers(anyComputer);
  const mapComputers = useMapComputers(!remoteClient && computersChoiceLoaded && showComputers);
  const busyBotIds = bots.filter((bot) => bot.busy).map((bot) => bot.id).join(" ");
  const browsingSites = useMapBrowsing(!remoteClient && admin === true && busyBotIds !== "", busyBotIds);
  const [taggedBotIds, setTaggedBotIds] = useState<string[]>([]);
  const [sent, setSent] = useState<{ botIds: string[]; key: number } | null>(null);
  const sentTimer = useRef<number | undefined>(undefined);
  const acknowledgeSent = useCallback((botIds: string[]) => {
    window.clearTimeout(sentTimer.current);
    setSent((previous) => ({ botIds, key: (previous?.key ?? 0) + 1 }));
    sentTimer.current = window.setTimeout(() => setSent(null), SENT_HIGHLIGHT_MS);
  }, []);
  useEffect(() => () => window.clearTimeout(sentTimer.current), []);
  const office = useSettingsPlace();
  const composerTeams = useMemo(() => sections.map((section) => ({ key: section.key, name: section.name, count: section.chiefs.length + section.members.length })), [sections]);

  // `background`: the 3-second poll, which never wakes a Cloud home that went to sleep.
  const refresh = useCallback(async (background = false) => {
    try {
      setSnapshot(await api("/api/team-map", background ? { background } : undefined));
      setRefreshError(null);
    } catch (requestError) {
      setRefreshError(requestError instanceof Error ? requestError.message : String(requestError));
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh(true);
    }, 3_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const moveBot = async (bot: Bot, destination: string) => {
    setError(null);
    try {
      const result: { sections: string[]; bots: Bot[] } = await api("/api/sidebar-sections", {
        method: "POST", body: JSON.stringify({ name: destination, botIds: [bot.id] }),
      });
      dispatch({ type: "sections", sections: result.sections });
      for (const patched of result.bots) dispatch({ type: "botPatched", bot: patched });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      throw cause;
    }
  };

  const requestMove = (bot: Bot, destination: string) => new Promise<boolean>((resolve) => {
    pendingMoveRef.current?.resolve(false);
    setPendingMove({ bot, destination, resolve });
  });
  const cancelMove = useCallback(() => {
    pendingMoveRef.current?.resolve(false);
    setPendingMove(null);
  }, []);

  return (
    <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-app text-ink">
      <header {...dragProps} className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-hairline/40 px-6 py-4 max-md:pl-12">
        <div>
          <div className="flex items-center gap-2.5">
            {office ? <PlaceMark place={{ ...office, named: office.named ? (true as const) : undefined }} size={22} /> : <UsersRound size={18} className="text-ink-secondary" />}
            {office && <span data-office-name className="text-[17px] font-semibold">{office.name}</span>}
            <h1 className={cn("font-semibold", office ? "text-[13px] text-ink-secondary" : "text-[17px]")}>{t("canvas.title")}</h1>
            <span className="ml-1 text-[11px] text-ink-secondary">{office ? t(sections.length === 1 ? "canvas.officeCountsOne" : "canvas.officeCounts", { departments: sections.length, bots: teamMapBotCount(bots.length) }) : teamMapBotCount(bots.length)}</span>
          </div>
          <p className="mt-1 text-[12px] text-ink-secondary">{t("canvas.description")}</p>
        </div>
        <div className="flex items-center gap-2">
          <button data-team-map-work onClick={() => dispatch({ type: "showWork" })} className="flex items-center gap-1.5 rounded-lg border border-hairline/60 bg-panel px-3 py-2 text-[12px] font-medium text-ink-secondary transition-colors hover:bg-control hover:text-ink">
            <ListTodo size={14} aria-hidden="true" />{t("work.title")}
          </button>
          {!remoteClient && <>
          <button data-coordination-open onClick={() => setCoordinationOpen(true)} className={cn("flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[12px] font-medium transition-colors", coordinationSet ? "border-accent/40 bg-accent/10 text-accent" : "border-hairline/60 bg-panel text-ink-secondary hover:bg-control hover:text-ink")}>
            <Network size={14} />
            {coordinationSet ? t("team.coordination.buttonChoice", { choice: t(REACH_LABEL[reach]) }) : t("team.coordination.button")}
          </button>
          <button onClick={() => setShowComputers(!showComputers)} aria-pressed={showComputers} title={t("canvas.showComputersHint")}
            className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-[12px] font-medium transition-colors", showComputers ? "border-accent/40 bg-accent/10 text-ink" : "border-hairline/60 bg-panel text-ink-secondary hover:bg-control hover:text-ink")}>
            <span aria-hidden className={cn("relative h-4 w-7 shrink-0 rounded-full transition-colors", showComputers ? "bg-accent" : "bg-control")}>
              <span className={cn("absolute top-0.5 size-3 rounded-full bg-white shadow-sm transition-[left]", showComputers ? "left-3.5" : "left-0.5")} />
            </span>
            {t("canvas.showComputers")}
          </button>
          <button onClick={() => setComputersOpen((value) => !value)} aria-expanded={computersOpen} data-team-map-desktops
            className={cn("flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[12px] font-medium transition-colors", computersOpen ? "border-accent/40 bg-accent/10 text-ink" : "border-hairline/60 bg-panel text-ink-secondary hover:bg-control hover:text-ink")}>
            <Monitor size={14} />{t("canvas.computers")}
          </button>
          {admin !== false && <details className="relative" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.removeAttribute("open"); }} onKeyDown={(event) => {
            if (event.key === "Escape") { event.currentTarget.removeAttribute("open"); event.currentTarget.querySelector("summary")?.focus(); }
          }}>
            <summary aria-label={t("canvas.addToMap")} className="flex cursor-pointer list-none items-center gap-1.5 rounded-lg border border-hairline/60 bg-panel px-3 py-2 text-[12px] font-medium hover:bg-control [&::-webkit-details-marker]:hidden"><Plus size={14} /> {t("common.add")}</summary>
            <div className="absolute right-0 top-full z-40 mt-2 w-52 rounded-xl border border-hairline/60 bg-panel p-1.5 shadow-xl" onClick={(event) => {
              const details = event.currentTarget.closest("details"); details?.querySelector("summary")?.focus(); details?.removeAttribute("open");
            }}>
              <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-[12px] hover:bg-control" onClick={() => setTeamEditor({})}><Users size={14} />{t("team.create")}</button>
              <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-[12px] hover:bg-control" onClick={() => { setComputersOpen(true); setCreateComputerRequest((value) => value + 1); }}><Box size={14} />{t("canvas.cloudComputer")}</button>
              {placeOffered("vm", state.config) && <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-[12px] hover:bg-control" onClick={() => dispatch({ type: "toggleAppSettings", section: "computer", open: true })}><Monitor size={14} />{t("canvas.localVm")}</button>}
            </div>
          </details>}
          </>}
        </div>
      </header>
      {(error || refreshError) && <div role="alert" className="flex shrink-0 items-center justify-between gap-3 border-b border-danger/20 bg-danger/10 px-6 py-2 text-[12px] text-danger">
        {error || refreshError}
        <button aria-label={t("common.close")} className="rounded p-1 hover:bg-danger/10" onClick={() => { setError(null); setRefreshError(null); }}><X size={14} /></button>
      </div>}
      <div className="relative flex min-h-0 flex-1">
      <div className="relative flex min-h-0 min-w-0 flex-1">
      <TeamCanvas onInfo={remoteClient ? undefined : (key, name) => setDepartmentInfo({ key, name })} sections={sections} edges={edges} coordination={mapCoordination} canManage={!remoteClient && admin !== false} onMove={requestMove} taggedBotIds={taggedBotIds} browsingSites={browsingSites} tasks={tasks} sent={sent} bottomInset={bots.length ? 96 : 0}
        settling={!remoteClient && (!computersChoiceLoaded || (showComputers && !mapComputers.answered))}
        connectedBotIds={state.settingsOpen ? edges.flatMap((edge) => edge.sourceBotId === state.selectedId ? [edge.targetBotId] : edge.targetBotId === state.selectedId ? [edge.sourceBotId] : []) : []}
        onComputer={(bot) => openBotSettings(dispatch, "access", { botId: bot.id })}
        computers={showComputers && computersChoiceLoaded && !remoteClient ? mapComputers.computers : undefined} computerFrames={mapComputers.frames}
        onOpenComputer={(computer) => computer.kind === "team" ? setComputersOpen(true) : dispatch({ type: "toggleComputer", open: true, botId: computer.id })}
        teamComputers={Object.fromEntries(computers.filter((computer) => computer.section !== null).map((computer) => [computer.section!, { name: computer.name, state: computer.state }]))}
        onTeamComputer={() => setComputersOpen(true)}
        onComputerDrop={(id, section) => { if (!remoteClient) { setComputersOpen(true); setComputerDrop({ id, section }); } }} />
      {bots.length > 0 && <MapComposer bots={bots} teams={composerTeams} onTagged={setTaggedBotIds} onSent={acknowledgeSent} />}
      </div>
      {!remoteClient && <CanvasComputers open={computersOpen} createRequest={createComputerRequest} drop={computerDrop} sections={sections}
        onClose={() => setComputersOpen(false)} onDropHandled={clearComputerDrop} onChange={setComputers} />}
      </div>
      {edges.length > 0 && <details className="shrink-0 border-t border-hairline/40 bg-panel px-6 py-3">
        <summary className="cursor-pointer text-[12px] text-ink-secondary">{t("canvas.whoHandsOn")} · {edges.length}</summary>
        <div className="mt-3 max-h-48 space-y-2 overflow-y-auto">{edges.slice(0, 12).map((edge) => <EdgeRow key={`${edge.sourceBotId}:${edge.targetBotId}`} edge={edge} bots={bots} />)}</div>
      </details>}
      {contextEditor && (
        <SectionContextDialog
          section={contextEditor.section}
          label={contextEditor.label}
          onClose={() => setContextEditor(null)}
        />
      )}
      {teamEditor && <TeamDialog {...teamEditor} onClose={() => setTeamEditor(null)} />}
      {peopleEditor && <DepartmentPeopleDialog section={peopleEditor} onClose={() => setPeopleEditor(null)} />}
      {defaultsEditor && <DepartmentDefaultsDialog key={defaultsEditor} section={defaultsEditor} onClose={() => setDefaultsEditor((current) => (current === defaultsEditor ? null : current))} />}
      {departmentInfo && <DepartmentInfoCard name={departmentInfo.name} section={departmentInfo.key} actions={departmentActions(departmentInfo)} onClose={() => setDepartmentInfo(null)} />}
      <DepartmentDialogs open={departmentDialog} onClose={() => setDepartmentDialog(null)} />
      {coordinationOpen && <InterDepartmentDialog onClose={() => setCoordinationOpen(false)} />}
      {memoryEditor && <TeamMemoryDialog key={memoryEditor.section} {...memoryEditor} onClose={() => setMemoryEditor(null)} />}
      <ConfirmDialog open={pendingMove !== null} tone="neutral" title={t("canvas.moveConfirmTitle", { name: pendingMove?.bot.name ?? t("canvas.bot"), team: pendingMove?.destination || t("settings.section.general") })}
        body={t("canvas.moveConfirmBody")}
        confirmLabel={t("canvas.moveConfirm") } onCancel={cancelMove} onConfirm={() => {
          const move = pendingMoveRef.current;
          if (!move) return;
          setPendingMove(null);
          void moveBot(move.bot, move.destination).then(() => move.resolve(true), () => move.resolve(false));
        }} />
      <ConfirmDialog open={deletingTeam !== null} title={t("team.deleteTitle", { name: deletingTeam ?? "" })}
        body={t("team.deleteKeepBotsSimple")}
        confirmLabel={t("team.delete")} onCancel={() => setDeletingTeam(null)} onConfirm={() => {
          const name = deletingTeam;
          setDeletingTeam(null);
          if (!name) return;
          void api(`/api/sidebar-sections?section=${encodeURIComponent(name)}`, { method: "DELETE" })
            .then(({ sections: names }) => dispatch({ type: "sections", sections: names }))
            .catch((cause) => setError(cause instanceof Error ? cause.message : String(cause)));
        }} />
    </main>
  );
}

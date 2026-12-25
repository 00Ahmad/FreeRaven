import { useCallback, useMemo, useState } from "react";
import { X } from "lucide-react";

import { stricterReach } from "../../shared/department-reach";
import type { TeamComputer } from "../../shared/team-computer";
import { t } from "@/lib/i18n";
import { useMapBrowsing } from "@/lib/map-browsing";
import { useMapComputers, useShowComputers } from "@/lib/map-computers";
import { mapScope } from "@/lib/office/team-map-scope";
import { useOfficeChoice } from "@/lib/office/view-choice";
import { placeOffered } from "@/lib/place";
import { buildTeamMapEdges, teamMapTaskByBot } from "@/lib/team-map";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { openBotSettings } from "./bot-panel/panel-link";
import { CanvasComputers } from "./CanvasComputers";
import { InterDepartmentDialog } from "./InterDepartmentDialog";
import { MapComposer } from "./MapComposer";
import { useOffice } from "./office/office-context";
import { TeamCanvas } from "./TeamCanvas";
import { HandoffList } from "./team-map/HandoffList";
import { MapTools } from "./team-map/MapTools";
import { useBotMove } from "./team-map/use-bot-move";
import { useDepartmentDialogs } from "./team-map/use-department-dialogs";
import { useSentHighlight } from "./team-map/use-sent-highlight";
import { useTeamMapSnapshot } from "./team-map/use-team-map-snapshot";

const COMPOSER_HEIGHT = 96;

export function TeamMapPage() {
  const dispatch = useStoreDispatch();
  const state = useStoreSelector((store) => ({
    departmentMeta: store.departmentMeta,
    config: store.config,
    selectedId: store.selectedId,
    settingsOpen: store.settingsOpen,
  }), sameFields);
  const { bots, sections, department, view, error: workError } = useOffice();
  const { taskId } = useOfficeChoice();
  const remoteClient = window.ogb?.remoteClient?.active === true;
  const admin = useOwnerOrAdmin();
  const { snapshot, error: refreshError, dismissError } = useTeamMapSnapshot();
  const [error, setError] = useState<string | null>(null);
  const move = useBotMove(setError);
  const departments = useDepartmentDialogs({ remoteClient, onError: setError });
  const [coordinationOpen, setCoordinationOpen] = useState(false);
  const { coordination, ruleFloor } = state.departmentMeta;
  const reach = stricterReach(coordination.reach, ruleFloor);
  const mapCoordination = useMemo(() => ({ ...coordination, reach }), [coordination, reach]);

  const shown = useMemo(() => mapScope(sections, bots, department), [sections, bots, department]);
  const edges = useMemo(() => buildTeamMapEdges(shown.bots, snapshot), [shown.bots, snapshot]);
  const tasks = useMemo(() => teamMapTaskByBot(snapshot), [snapshot]);
  const connectedBotIds = useMemo(() => (state.settingsOpen ? edges.flatMap((edge) => edge.sourceBotId === state.selectedId ? [edge.targetBotId]
    : edge.targetBotId === state.selectedId ? [edge.sourceBotId] : []) : []), [edges, state.selectedId, state.settingsOpen]);

  const [desktopsOpen, setDesktopsOpen] = useState(false);
  const [createComputerRequest, setCreateComputerRequest] = useState(0);
  const [computers, setComputers] = useState<TeamComputer[]>([]);
  const [computerDrop, setComputerDrop] = useState<{ id: string; section: string } | null>(null);
  const clearComputerDrop = useCallback(() => setComputerDrop(null), []);
  const teamComputers = useMemo(() => Object.fromEntries(computers.flatMap((computer) => computer.section === null ? [] : [[computer.section, { name: computer.name, state: computer.state }]])), [computers]);
  const anyComputer = bots.some((bot) => bot.computer === "cloud" && bot.cloudBackend !== "vps") || computers.some((computer) => computer.section !== null);
  const { show: showScreens, loaded: screensChoiceLoaded, choose: setShowScreens } = useShowComputers(anyComputer);
  const screens = !remoteClient && screensChoiceLoaded && showScreens;
  const mapComputers = useMapComputers(screens);

  const busyBotIds = bots.filter((bot) => bot.busy).map((bot) => bot.id).join(" ");
  const browsingSites = useMapBrowsing(!remoteClient && admin === true && busyBotIds !== "", busyBotIds);
  const [taggedBotIds, setTaggedBotIds] = useState<string[]>([]);
  const { sent, acknowledge } = useSentHighlight();
  const composerTeams = useMemo(() => sections.map((section) => ({ key: section.key, name: section.name, count: section.chiefs.length + section.members.length })), [sections]);

  const settling = (view === null && workError === null) || (!remoteClient && (!screensChoiceLoaded || (showScreens && !mapComputers.answered)));
  const problem = error || refreshError;
  return (
    <>
      <h1 className="sr-only">{t("canvas.title")}</h1>
      {!remoteClient && <MapTools
        coordination={{ reach: reach !== "open" || coordination.enabled ? reach : undefined, onOpen: () => setCoordinationOpen(true) }}
        screens={{ shown: showScreens, onChange: setShowScreens }}
        desktops={{ open: desktopsOpen, onToggle: () => setDesktopsOpen((open) => !open) }}
        add={admin === false ? undefined : {
          onTeam: departments.createTeam,
          onCloudComputer: () => { setDesktopsOpen(true); setCreateComputerRequest((value) => value + 1); },
          onLocalVm: placeOffered("vm", state.config) ? () => dispatch({ type: "toggleAppSettings", section: "computer", open: true }) : undefined,
        }} />}
      {problem && <div role="alert" className="flex shrink-0 items-center justify-between gap-3 border-b border-danger/20 bg-danger/10 px-4 py-2 text-[13px] text-danger">
        <span className="min-w-0">{problem}</span>
        <button type="button" aria-label={t("common.close")} className="shrink-0 rounded p-1 hover:bg-danger/10" onClick={() => { setError(null); dismissError(); }}><X size={14} aria-hidden="true" /></button>
      </div>}
      <div className="relative flex min-h-0 flex-1">
        <div className="relative flex min-h-0 min-w-0 flex-1">
          <TeamCanvas sections={shown.sections} department={department} work={view} openRowId={taskId} edges={edges} tasks={tasks} coordination={mapCoordination}
            canManage={!remoteClient && admin !== false} onMove={move.requestMove} onInfo={remoteClient ? undefined : departments.openInfo}
            taggedBotIds={taggedBotIds} sent={sent} browsingSites={browsingSites} connectedBotIds={connectedBotIds}
            bottomInset={bots.length ? COMPOSER_HEIGHT : 0} settling={settling}
            onComputer={(bot) => openBotSettings(dispatch, "access", { botId: bot.id })}
            computers={screens ? mapComputers.computers : undefined} computerFrames={mapComputers.frames}
            onOpenComputer={(computer) => computer.kind === "team" ? setDesktopsOpen(true) : dispatch({ type: "toggleComputer", open: true, botId: computer.id })}
            teamComputers={teamComputers} onTeamComputer={() => setDesktopsOpen(true)}
            onComputerDrop={(id, section) => { if (!remoteClient) { setDesktopsOpen(true); setComputerDrop({ id, section }); } }} />
          {bots.length > 0 && <MapComposer bots={bots} teams={composerTeams} onTagged={setTaggedBotIds} onSent={acknowledge} />}
        </div>
        {!remoteClient && <CanvasComputers open={desktopsOpen} createRequest={createComputerRequest} drop={computerDrop} sections={sections}
          onClose={() => setDesktopsOpen(false)} onDropHandled={clearComputerDrop} onChange={setComputers} />}
      </div>
      <HandoffList edges={edges} bots={shown.bots} />
      {departments.dialogs}
      {coordinationOpen && <InterDepartmentDialog onClose={() => setCoordinationOpen(false)} />}
      {move.dialog}
    </>
  );
}

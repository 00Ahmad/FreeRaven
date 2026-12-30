import { useCallback, useMemo, useRef, useState, type DragEvent as ReactDragEvent, type FocusEvent, type PointerEvent as ReactPointerEvent } from "react";

import type { DepartmentCoordination } from "../../shared/departments";
import type { MapComputer, MapComputerState } from "../../shared/map-computer";
import type { OfficeWorkView, TeamMapTask } from "../../shared/office-work";
import type { TeamMapBotHealth } from "../../shared/team-map";
import { cn } from "@/lib/cn";
import { activeDepartmentLinks, departmentPairKey } from "@/lib/cross-dept-handoff";
import { t } from "@/lib/i18n";
import { browsingSiteOf } from "@/lib/map-browsing";
import { CULL_FROM, drawnIds } from "@/lib/map-viewport";
import { botMatches, isFiltering } from "@/lib/office/office-find";
import { useOfficeFilter } from "@/lib/office/office-find-store";
import { mapViewKey } from "@/lib/office/map-view-memory";
import { reveal } from "@/lib/office/project-map-view";
import type { ShownFrame } from "@/lib/map-computers";
import { mapColumns, mapFitKey, mapGeometries, mapTiles } from "@/lib/office/team-map-layout";
import { spokeWork } from "@/lib/office/team-map-spokes";
import { botWork, rowsByBot, type BotRow } from "@/lib/office/team-map-work";
import { chooseOffice } from "@/lib/office/view-choice";
import { COMPUTER_DRAG_TYPE, orderBots, reorderBot, type Point, type View } from "@/lib/team-canvas";
import { dropSlot, type DropSlot } from "@/lib/team-canvas-arrange";
import { withoutSpokes } from "@/lib/team-canvas-compact";
import { departmentLinkLines, linkLabelSpot } from "@/lib/team-canvas-dept-links";
import { botCardBoxes, handoffLines } from "@/lib/team-canvas-handoffs";
import { hubPeerLines, hubTile } from "@/lib/team-canvas-hub";
import type { TeamMapEdge, TeamMapSection } from "@/lib/team-map";
import type { Bot } from "@/state/store";
import { sameFields, useStoreSelector } from "@/state/store-select";
import { BotAvatar } from "./Avatar";
import { ComputerNode } from "./ComputerNode";
import { FIND_MARK_CLASS, markOf, useMapFind, useMinimap } from "./map-viewport/map-find";
import { coveredSides, MapViewport } from "./map-viewport/MapViewport";
import { NoMatches } from "./office/OfficeFindBar";
import { BotCard } from "./team-map/BotCard";
import { CardFocusContext, useCardFocusStops } from "./team-map/card-focus";
import { DepartmentLines, HandoffLines, SpokeLines } from "./team-map/CanvasLines";
import { cardView, PLAIN_CARD } from "./team-map/card-view";
import { currentActivity } from "./team-map/current-activity";
import { DepartmentFrame } from "./team-map/DepartmentFrame";
import { useCanvasArrangement } from "./team-map/use-canvas-arrangement";
import { useCanvasView } from "./team-map/use-canvas-view";
import { useSettled } from "./team-map/use-settled";
import { deptLinkLabel, deptLinkLabelSize, TeamCanvasDeptLinkLabels, TeamCanvasDeptLinks } from "./TeamCanvasDeptLinks";

type Gesture = {
  id: number;
  start: Point;
  view: View;
  positions: Record<string, Point>;
  moved: boolean;
} & ({ kind: "team"; key: string; origin: Point } | { kind: "bot"; bot: Bot });

const NO_EDGES: TeamMapEdge[] = [];
const NO_COMPUTERS: MapComputer[] = [];
const NO_TASKS: Readonly<Record<string, TeamMapTask>> = {};
const NO_HEALTH: ReadonlyMap<string, TeamMapBotHealth> = new Map();
const departmentOf = (bot: Bot): string => bot.section?.trim() ?? "";

export interface TeamCanvasProps {
  sections: TeamMapSection<Bot>[];
  /** The one department shown, or null for all of them. */
  department?: string | null;
  /** What the office is working on; without it every card stays plain. */
  work?: OfficeWorkView | null;
  /** The row open in the details panel. */
  openRowId?: string | null;
  canManage: boolean;
  /** Moves the bot at once; false when it did not move. */
  onMove: (bot: Bot, destination: string) => Promise<boolean | void>;
  /** Given, each department shows ⓘ for its info card. */
  onInfo?: (key: string, name: string) => void;
  onComputer?: (bot: Bot) => void;
  onComputerDrop?: (resourceId: string, sectionKey: string) => void;
  onTeamComputer?: (sectionKey: string) => void;
  teamComputers?: Record<string, { name: string; state?: string }>;
  connectedBotIds?: string[];
  /** Computers drawn beside their bots; empty hides them and keeps the usual layout. */
  computers?: MapComputer[];
  computerFrames?: Record<string, ShownFrame>;
  onOpenComputer?: (computer: MapComputer) => void;
  /** Bots a message being typed on the map will go to. */
  taggedBotIds?: string[];
  /** Bot id to the site its built-in browser shows. */
  browsingSites?: Readonly<Record<string, string>>;
  /** Bot id to what it is on now; only conversations the reader may open. */
  tasks?: Readonly<Record<string, TeamMapTask>>;
  /** Bots a message from the map just went to; `key` changes with every send. */
  sent?: { botIds: string[]; key: number } | null;
  /** Height covered at the bottom (the map composer): fitting keeps the teams above it. */
  bottomInset?: number;
  /** Something that changes the layout, such as the computers drawn beside the bots, is still loading. */
  settling?: boolean;
  /** Who hands work to whom: each one is drawn as a line between the two cards. */
  edges?: TeamMapEdge[];
  coordination?: DepartmentCoordination;
  /** Bot id to how it is doing: time in its state, last active, failed runs. */
  health?: ReadonlyMap<string, TeamMapBotHealth>;
  /** The server's time now, for how long a bot has been in its state. */
  now?: number;
}

export function TeamCanvas({ sections, department = null, work = null, openRowId = null, canManage, onMove, onInfo, onComputer, onComputerDrop, onTeamComputer, teamComputers = {}, connectedBotIds = [], computers = NO_COMPUTERS, computerFrames = {}, onOpenComputer, taggedBotIds = [], browsingSites = {}, tasks = NO_TASKS, sent, bottomInset = 0, settling = false, edges = NO_EDGES, coordination, health = NO_HEALTH, now }: TeamCanvasProps) {
  const state = useStoreSelector((store) => ({
    bots: store.bots,
    selectedId: store.selectedId,
    settingsOpen: store.settingsOpen,
    computerStarts: store.computerStarts,
    instances: store.instances,
  }), sameFields);
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);
  const [focusedBotId, setFocusedBotId] = useState<string>();
  const [dragged, setDragged] = useState<{ bot: Bot; point: Point } | null>(null);
  const [heldTeam, setHeldTeam] = useState<string>();
  const [dropKey, setDropKey] = useState<string | null>(null);
  const [computerDropKey, setComputerDropKey] = useState<string | null>(null);
  const [insertion, setInsertion] = useState<DropSlot["anchor"] | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const arrangement = useCanvasArrangement();
  const { positions, orders, orderOf, loaded: layoutLoaded } = arrangement;
  const ready = useSettled(layoutLoaded && !settling);
  const alone = department !== null;

  const botById = useMemo(() => new Map(sections.flatMap((section) => [...section.chiefs, ...section.members]).map((bot) => [bot.id, bot] as const)), [sections]);
  const rows = useMemo(() => (work ? rowsByBot(work) : new Map<string, BotRow[]>()), [work]);
  const cards = useMemo(() => new Map([...botById.values()].map((bot) =>
    [bot.id, work ? cardView(botWork(bot, work, rows.get(bot.id)), openRowId, work.now) : PLAIN_CARD] as const)), [botById, work, rows, openRowId]);
  const geometries = useMemo(() => mapGeometries({
    sections, alone, computers, orderOf: (key) => (Object.hasOwn(orders, key) ? orders[key] : []), heightOf: (botId) => (cards.get(botId) ?? PLAIN_CARD).height,
  }), [sections, alone, computers, orders, cards]);
  const columns = useMemo(() => mapColumns({
    sections, alone, computers, orderOf: (key) => (Object.hasOwn(orders, key) ? orders[key] : []),
  }, { width: viewportSize.width, height: viewportSize.height - bottomInset }), [sections, alone, computers, orders, viewportSize, bottomInset]);
  const tiles = useMemo(() => mapTiles(sections, geometries, { alone, columns, positions, held: heldTeam }), [sections, geometries, alone, columns, positions, heldTeam]);
  const boxes = useMemo(() => botCardBoxes(tiles, geometries), [tiles, geometries]);
  const hub = useMemo(() => hubTile(tiles, geometries), [tiles, geometries]);
  const routed = useMemo(() => heldTeam === undefined ? edges : edges.filter((edge) => edge.state !== "connected"), [edges, heldTeam]);
  const handoffs = useMemo(() => {
    if (hub) return hubPeerLines(routed, hub.hub, hub.tile);
    const home = (botId: string) => geometries.find((geometry) => geometry.cards.some((card) => card.botId === botId));
    return handoffLines(withoutSpokes(routed, geometries), boxes, (edge) => home(edge.sourceBotId) === home(edge.targetBotId));
  }, [routed, boxes, hub, geometries]);
  const deptLinks = useMemo(() => departmentLinkLines(sections, tiles, coordination, state.bots), [sections, tiles, coordination, state.bots]);
  const liveDeptLinks = useMemo(() => activeDepartmentLinks(edges, state.bots), [edges, state.bots]);
  const placedDeptLinks = useMemo(() => deptLinks.map((line) => {
    const others = [...handoffs.map((handoff) => handoff.path), ...deptLinks.filter((other) => other !== line).map((other) => other.path)];
    const size = deptLinkLabelSize(deptLinkLabel(line, liveDeptLinks), liveDeptLinks.has(departmentPairKey(line.from, line.to)));
    return { ...line, label: linkLabelSpot(line, size, others, tiles) };
  }), [deptLinks, handoffs, liveDeptLinks, tiles]);
  const linkedPairs = useMemo(() => new Set(deptLinks.map((line) => departmentPairKey(line.from, line.to))), [deptLinks]);
  const openBotId = openRowId === null ? undefined : [...cards].find(([, card]) => (card.kind === "task" ? card.open : card.kind === "goals" && card.work.lines.some((line) => line.rowId === openRowId)))?.[0];
  const { viewer, fit } = useCanvasView({
    tiles, bottomInset, fitKey: mapFitKey(sections, geometries, department, [layoutLoaded, ready, work !== null]), packKey: columns.join(), memoryKey: mapViewKey("team", department),
    centered: state.settingsOpen ? boxes.get(state.selectedId) : undefined,
    followed: openBotId === undefined ? undefined : boxes.get(openBotId),
  }, setViewportSize);
  const viewport = viewer.region;
  const filter = useOfficeFilter(department);
  const filtering = isFiltering(filter);
  const order = useMemo(() => geometries.flatMap((geometry) => geometry.cards.map((card) => card.botId)), [geometries]);
  const matched = useMemo(() => (filtering ? order.filter((id) => {
    const bot = botById.get(id);
    return bot !== undefined && botMatches(filter, bot.name, rows.get(id) ?? []);
  }) : order), [order, filter, filtering, botById, rows]);
  const marks = useMapFind({ all: order, kept: matched, filtering }, (id) => {
    const box = boxes.get(id), region = viewport.current;
    if (!box || !region || !viewer.size.width) return;
    viewer.move(reveal(viewer.current(), box, { width: viewer.size.width, height: viewer.size.height - bottomInset }, coveredSides(region)), { byHand: true });
  });
  const minimap = useMinimap(tiles, boxes, marks);
  const drawn = useMemo(() => drawnIds(boxes, viewer.view, viewer.size, new Set([state.selectedId, openBotId, focusedBotId, dragged?.bot.id, marks.current].filter((id) => id !== undefined))),
    [boxes, viewer.view, viewer.size, state.selectedId, openBotId, focusedBotId, dragged?.bot.id, marks.current]);
  const cardFocus = useCardFocusStops(geometries, drawn);

  const laneOf = (bot: Bot) => {
    const section = sections.find((item) => item.key === departmentOf(bot));
    return section && { section, lane: orderBots(bot.chiefOfStaff ? section.chiefs : section.members, orderOf(section.key)) };
  };
  const saveBotOrder = ({ section, lane }: { section: TeamMapSection<Bot>; lane: Bot[] }, bot: Bot, index: number) => {
    const others = orderBots(bot.chiefOfStaff ? section.members : section.chiefs, orderOf(section.key));
    arrangement.saveOrder(section.key, [...reorderBot(lane, bot.id, index), ...others.map((item) => item.id)]);
    setAnnouncement(t("canvas.arrangedBot", { name: bot.name, team: section.name }));
  };
  const arrangeNow = useRef((_bot: Bot, _delta: number) => {});
  arrangeNow.current = (bot, delta) => {
    const place = laneOf(bot);
    if (place) saveBotOrder(place, bot, place.lane.findIndex((item) => item.id === bot.id) + delta);
  };
  const arrangeBot = useCallback((bot: Bot, delta: number) => arrangeNow.current(bot, delta), []);
  const showOnly = (key: string) => {
    chooseOffice({ department: key });
    viewport.current?.focus();
  };
  const savePositions = (next: Record<string, Point>) => arrangement.savePositions(next, sections.map((section) => section.key));

  const claim = (event: ReactPointerEvent<HTMLDivElement>): boolean => {
    if (gesture.current) return true;
    const element = event.target as HTMLElement;
    const handle = element.closest<HTMLElement>("[data-bot-id], [data-drag-bot]");
    const bot = botById.get(handle?.dataset.botId ?? handle?.dataset.dragBot ?? "");
    const teamKey = element.closest<HTMLElement>("[data-arrange-team]")?.dataset.arrangeTeam;
    if (!bot && teamKey === undefined) return element.closest(alone ? "button, a, input, article" : "button, a, input, [data-team-key]") !== null;
    if (bot && (moving || !layoutLoaded)) return true;
    if (teamKey !== undefined && !layoutLoaded) return true;
    const common = { id: event.pointerId, start: { x: event.clientX, y: event.clientY }, view: viewer.current(), positions, moved: false };
    const tile = teamKey === undefined ? undefined : tiles.find((item) => item.key === teamKey);
    if (bot) gesture.current = { ...common, kind: "bot", bot };
    else if (tile) gesture.current = { ...common, kind: "team", key: tile.key, origin: tile };
    else return true;
    suppressClick.current = false;
    // Capture only after the drag threshold: capturing earlier retargets a plain click to the canvas.
    return true;
  };
  const destinationAt = (x: number, y: number) => {
    const section = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-team-key]");
    return section && viewport.current?.contains(section) ? section.dataset.teamKey ?? null : null;
  };
  const slotAt = (bot: Bot, x: number, y: number) => {
    const place = laneOf(bot);
    if (!place) return null;
    return { place, slot: dropSlot(place.lane, bot.id, boxes, viewer.toWorld(x, y)) };
  };
  const placeOf = (active: Extract<Gesture, { kind: "team" }>, event: ReactPointerEvent<HTMLDivElement>) => ({ ...active.positions, [active.key]: {
    x: active.origin.x + (event.clientX - active.start.x) / active.view.scale,
    y: active.origin.y + (event.clientY - active.start.y) / active.view.scale,
  } });
  const move = (event: ReactPointerEvent<HTMLDivElement>) => {
    const active = gesture.current;
    if (!active || active.id !== event.pointerId) return;
    if (event.buttons === 0) { finish(event, true); return; }
    const dx = event.clientX - active.start.x, dy = event.clientY - active.start.y;
    if (!active.moved && Math.hypot(dx, dy) < 5) return;
    active.moved = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (active.kind === "team") { setHeldTeam(active.key); arrangement.showPositions(placeOf(active, event)); }
    if (active.kind === "bot") {
      const bounds = event.currentTarget.getBoundingClientRect();
      setDragged({ bot: active.bot, point: { x: event.clientX - bounds.left, y: event.clientY - bounds.top } });
      const destination = destinationAt(event.clientX, event.clientY);
      const sameTeam = destination === departmentOf(active.bot);
      setDropKey(sameTeam || canManage ? destination : null);
      setInsertion(sameTeam ? slotAt(active.bot, event.clientX, event.clientY)?.slot.anchor ?? null : null);
    }
  };
  const finish = (event?: ReactPointerEvent<HTMLDivElement>, cancelled = false) => {
    const active = gesture.current;
    if (!active || (event && active.id !== event.pointerId)) return;
    gesture.current = null;
    suppressClick.current = active.moved;
    window.setTimeout(() => { suppressClick.current = false; }, 0);
    setDragged(null);
    setHeldTeam(undefined);
    setDropKey(null);
    setInsertion(null);
    if (viewport.current?.hasPointerCapture(active.id)) viewport.current.releasePointerCapture(active.id);
    if (!active.moved) return;
    if (cancelled) {
      if (active.kind === "team") arrangement.showPositions(active.positions);
      return;
    }
    if (active.kind === "team" && event) savePositions(placeOf(active, event));
    if (active.kind === "bot" && event) {
      const destination = destinationAt(event.clientX, event.clientY);
      if (destination === null) return;
      if (destination === departmentOf(active.bot)) {
        const drop = slotAt(active.bot, event.clientX, event.clientY);
        if (drop) saveBotOrder(drop.place, active.bot, drop.slot.index);
        return;
      }
      if (!canManage) return;
      const words = { name: active.bot.name, team: destination || t("settings.section.general") };
      setMoving(active.bot.id);
      void onMove(active.bot, destination).then((moved) => {
        setAnnouncement(moved === false ? "" : t("canvas.moved", words));
      }).catch((error: unknown) => {
        setAnnouncement(error instanceof Error ? error.message : String(error));
      }).finally(() => setMoving(null));
    }
  };

  const computerById = new Map(computers.map((computer) => [computer.id, computer] as const));
  const usersOf = (computer: MapComputer) => computer.botIds.flatMap((id) => botById.get(id) ?? []);
  const shownState = (computer: MapComputer, users: Bot[]): MapComputerState => {
    if (computer.state === "idle" && users.some((bot) => bot.busy)) return "working";
    if (computer.state !== "working" && users.some((bot) => state.computerStarts[bot.id])) return "starting";
    return computer.state;
  };
  const dropSection = sections.find((section) => section.key === dropKey);
  const dropHint = computerDropKey !== null ? t("canvas.assignComputer", { team: sections.find((section) => section.key === computerDropKey)?.name ?? computerDropKey })
    : dragged && dropSection
      ? t(departmentOf(dragged.bot) === dropSection.key ? "canvas.arrangeBot" : "canvas.moveBot", { name: dragged.bot.name, team: dropSection.name })
      : null;
  const heldOver = (key: string) => computerDropKey === key || (dragged !== null && dropKey === key && departmentOf(dragged.bot) !== key);
  const computerTarget = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!canManage || !onComputerDrop || !event.dataTransfer.types.includes(COMPUTER_DRAG_TYPE)) return undefined;
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-team-key]");
    return target && event.currentTarget.contains(target) ? target.dataset.teamKey ?? null : null;
  };

  const drawBot = (bot: Bot, box: { x: number; y: number; width: number }, mark = markOf(marks, bot.id)) => (
    <div key={bot.id} data-map-card={bot.id} data-find={mark} className={cn("absolute", mark && FIND_MARK_CLASS[mark])} style={{ left: box.x, top: box.y }}>
      {insertion?.botId === bot.id && <div data-drop-mark className={cn("pointer-events-none absolute inset-x-1 h-0.5 rounded bg-accent", insertion.after ? "-bottom-[9px]" : "-top-[9px]")} />}
      <BotCard bot={bot} view={cards.get(bot.id) ?? PLAIN_CARD} width={box.width} now={now ?? work?.now ?? 0} openRowId={openRowId} health={health.get(bot.id)}
        selected={state.selectedId === bot.id && state.settingsOpen} moving={dragged?.bot.id === bot.id || moving === bot.id}
        connected={connectedBotIds.includes(bot.id)} tagged={taggedBotIds.includes(bot.id)} sent={sent?.botIds.includes(bot.id) ? sent.key : undefined}
        browsing={browsingSiteOf(bot, browsingSites)} task={tasks[bot.id]} onComputer={onComputer} onArrange={layoutLoaded ? arrangeBot : undefined} />
    </div>
  );

  const trackFocus = (event: FocusEvent<HTMLDivElement>) => {
    if (boxes.size < CULL_FROM) return;
    setFocusedBotId(event.target.closest<HTMLElement>("[data-map-card]")?.dataset.mapCard);
  };

  return <MapViewport viewer={viewer} label={t("canvas.region")} data-team-canvas onFit={fit} fitLabel={t("canvas.fit")} fitTitle={t("canvas.fitHint")}
    claim={claim} onPinch={() => finish(undefined, true)} busy={() => gesture.current !== null}
    worldProps={{ "data-canvas-world": true, style: { visibility: ready ? undefined : "hidden" } }}
    onPointerMove={move} onPointerUp={(event) => finish(event)} onPointerCancel={(event) => finish(event, true)}
    onDragOver={(event) => {
      const key = computerTarget(event);
      if (key === undefined) return;
      setComputerDropKey(key);
      if (key !== null) { event.preventDefault(); event.dataTransfer.dropEffect = "link"; }
    }}
    onDragLeave={(event) => {
      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setComputerDropKey(null);
    }}
    onDrop={(event) => {
      setComputerDropKey(null);
      const key = computerTarget(event);
      const resourceId = event.dataTransfer.getData(COMPUTER_DRAG_TYPE);
      if (key === undefined || key === null || !sections.some((section) => section.key === key) || !resourceId) return;
      event.preventDefault();
      onComputerDrop?.(resourceId, key);
    }}
    onDragEnd={() => setComputerDropKey(null)}
    onPointerLeave={() => { if (gesture.current && !gesture.current.moved) finish(undefined, true); }}
    onLostPointerCapture={() => { if (gesture.current) finish(undefined, true); }}
    onFocus={trackFocus}
    onClickCapture={(event) => { if (suppressClick.current) { suppressClick.current = false; event.preventDefault(); event.stopPropagation(); } }}
    onKeyDown={(event) => { if (event.key === "Escape") finish(undefined, true); }}
    bottomInset={bottomInset}
    minimap={minimap}
    overlay={<>
      {filtering && matched.length === 0 && <div className="pointer-events-none absolute inset-x-0 top-4 z-20 flex justify-center px-4"><NoMatches department={department} floating /></div>}
      {dragged && <div className="pointer-events-none absolute z-40 rounded-xl border border-accent/40 bg-card px-4 py-3 text-[13px] shadow-lg" style={{ left: dragged.point.x + 16, top: dragged.point.y + 16 }}>
      <span className="flex items-center gap-2"><BotAvatar bot={dragged.bot} size={24} animated={false} />{dragged.bot.name}</span>
      {dropHint && <p className="mt-1 text-[12px] leading-4 text-ink-secondary">{dropHint}</p>}
    </div>}
    </>}
    footer={<div className="min-w-0 rounded-lg bg-app/90 px-2 py-1.5 text-[12px] leading-4 text-ink-secondary">
      <p className={bottomInset ? "sr-only" : "max-sm:hidden"}>{t("canvas.hint")}</p>
      <p role="status" aria-live="polite" className="max-w-[440px]">{dropHint ?? announcement}</p>
    </div>}>
      <CardFocusContext.Provider value={cardFocus}>
      {sections.map((section, index) => {
        const tile = tiles[index], geometry = geometries[index];
        const [chief] = section.chiefs;
        return <DepartmentFrame key={section.key} section={section} tile={tile} onInfo={onInfo} dropHint={heldOver(section.key) ? dropHint : null}
          arrange={alone ? undefined : { ready: layoutLoaded, onNudge: (to) => savePositions({ ...positions, [section.key]: to }), onShowOnly: () => showOnly(section.key) }}
          computer={Object.hasOwn(teamComputers, section.key) ? teamComputers[section.key] : undefined}
          onComputer={onTeamComputer ? () => onTeamComputer(section.key) : undefined}>
          <DepartmentLines geometry={geometry} busy={(botId) => botById.get(botId)?.busy === true} />
          {geometry.spokes && chief && <SpokeLines spokes={geometry.spokes} workOf={(botId) => spokeWork(chief.id, botId, rows.get(botId), edges)} />}
          {geometry.cards.map((card) => {
            const bot = botById.get(card.botId);
            return bot && (drawn === null || drawn.has(bot.id)) ? drawBot(bot, card) : null;
          })}
          {geometry.monitors.map((monitor) => {
            const computer = computerById.get(monitor.id);
            if (!computer) return null;
            const users = usersOf(computer);
            return <ComputerNode key={computer.id} computer={computer} bots={users} x={monitor.x} y={monitor.y}
              frameUrl={Object.hasOwn(computerFrames, computer.id) ? computerFrames[computer.id].url : undefined}
              state={shownState(computer, users)} activity={currentActivity(users.find((bot) => bot.busy), state.instances)}
              onOpen={onOpenComputer ? () => onOpenComputer(computer) : undefined} />;
          })}
          {!geometry.cards.length && <p className="absolute start-5 top-16 flex h-[126px] w-[236px] items-center justify-center rounded-xl border border-dashed border-hairline/70 px-6 text-center text-[12px] leading-relaxed text-ink-secondary">{t("canvas.dropHere")}</p>}
        </DepartmentFrame>;
      })}
      </CardFocusContext.Provider>
      <TeamCanvasDeptLinks lines={deptLinks} live={liveDeptLinks} />
      <HandoffLines lines={handoffs} botById={botById} linkedPairs={linkedPairs} clipped={hub !== undefined} />
      <TeamCanvasDeptLinkLabels lines={placedDeptLinks} live={liveDeptLinks} />
  </MapViewport>;
}

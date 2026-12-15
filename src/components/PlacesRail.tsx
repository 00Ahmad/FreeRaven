import { useEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from "react";
import { Cloud, Laptop, MoreHorizontal, Plus, Search, Server } from "lucide-react";
import { track } from "@/lib/analytics";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { useAdvancedMode } from "@/lib/interface-mode";
import { useBesideFramed } from "@/lib/chrome-rail";
import { useRailSheetRequests } from "@/lib/rail-sheet-request";
import { computerName, usePlaces, type RailPlace } from "@/lib/places";
import { AccountsSheet, switchNote } from "./AccountMenu";
import { useDesktopCapabilities, windowFramed } from "./DesktopCapabilities";
import { MakeHomeConfirm } from "./MakeHomeLine";
import { MENU_ROW, MENU_SHEET } from "./menu-recipe";
import { PlaceAddSheet } from "./PlaceAddSheet";
import { placeLabel, placeStatus } from "./place-label";
import { PlaceSettings } from "./place-settings/PlaceSettings";
import { placeHasSettings } from "./place-settings/place-settings-rows";
import { PlaceMark, TILE, tileRadius } from "./PlaceMark";
import { RailFoot } from "./rail-foot-lazy";

/** Tiles before ⋯ opens the searchable list of every place. */
export const RAIL_SHOWN = 8;

export { placeLabel };

/** A Cloud of the person's own, a team's Cloud or another account's: not a server they run, this computer or an account. */
export const cloudTile = (place: RailPlace): boolean => (place.kind === "cloud" || place.kind === "team") && !place.server;

/** What a screen reader hears for a tile: its words, and that it is a Cloud when it is one. */
export const tileLabel = (place: RailPlace, now = Date.now()): string => (cloudTile(place) ? t("rail.cloudLabel", { label: placeLabel(place, now) }) : placeLabel(place, now));

/** Whether a tile does anything: opens its place, or, for a server of the person's own not connected yet, shows how
 * to connect it (only where a pairing link can be pasted). */
export const placeActs = (place: RailPlace, canPair: boolean): boolean => place.opens || (place.pairs === true && canPair);

/** The tiles before ⋯: every place up to RAIL_SHOWN; past that the first ones, with the place on screen always among them. */
export function shownPlaces(places: RailPlace[], limit = RAIL_SHOWN): RailPlace[] {
  if (places.length <= limit) return places;
  const first = places.slice(0, limit - 1), active = places.find((place) => place.active);
  return [...first, active && !first.includes(active) ? active : places[limit - 1]!];
}

/** Places whose name, or account's address, has every word typed, in the rail's order. */
export function matchingPlaces(places: RailPlace[], query: string): RailPlace[] {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return places.filter((place) => {
    const name = `${place.kind === "computer" ? computerName(place) : place.name} ${place.email ?? ""}`.toLocaleLowerCase();
    return words.every((word) => name.includes(word));
  });
}

/** A divider goes between two places of different groups; with one account no place has a group, so none does. */
export const startsGroup = (places: RailPlace[], at: number): boolean => at > 0 && places[at]!.group !== places[at - 1]!.group;

/** The tile's progress, drawn round its edge: a 2px line 1px off the tile, its corners in step with the tile's, on whole
 * pixels at any scale. The line starts at the top edge's middle and runs clockwise. */
function ProgressRing({ value = 0, waiting = false }: { value?: number; waiting?: boolean }) {
  const box = TILE + 6, inset = 1, side = box - 2 * inset, corner = tileRadius(TILE) + 2;
  const around = 4 * (side - 2 * corner) + 2 * Math.PI * corner;
  const shown = waiting ? 0.28 : Math.max(0.06, Math.min(1, value));
  const edge = `M ${box / 2} ${inset} H ${box - inset - corner} A ${corner} ${corner} 0 0 1 ${box - inset} ${inset + corner} V ${box - inset - corner}`
    + ` A ${corner} ${corner} 0 0 1 ${box - inset - corner} ${box - inset} H ${inset + corner} A ${corner} ${corner} 0 0 1 ${inset} ${box - inset - corner}`
    + ` V ${inset + corner} A ${corner} ${corner} 0 0 1 ${inset + corner} ${inset} Z`;
  return <svg aria-hidden="true" data-rail-ring={waiting ? "waiting" : Math.round(value * 100)} width={box} height={box} viewBox={`0 0 ${box} ${box}`}
    className={cn("pointer-events-none absolute -left-[3px] -top-[3px]", waiting && "animate-pulse motion-reduce:animate-none")}>
    <path d={edge} fill="none" stroke="var(--color-hairline)" strokeWidth={2} />
    <path d={edge} fill="none" stroke="var(--color-accent)" strokeWidth={2} strokeLinecap="round" strokeDasharray={`${shown * around} ${around}`}
      className="transition-[stroke-dasharray] duration-500 motion-reduce:transition-none" />
  </svg>;
}

/** What kind of place a mark is, at its bottom-right corner: a cloud for a Cloud, a server for a server of the person's
 * own, a laptop for a workspace of this computer's own with a name of its own. The ring is the rail's own surface, so it
 * reads on any tile colour in either theme. */
function KindBadge({ place }: { place: RailPlace }) {
  if (cloudTile(place)) return <span aria-hidden="true" data-rail-cloud
    className="pointer-events-none absolute -bottom-1 -right-1 grid size-3.5 place-items-center rounded-full border-2 border-(--rail-surface) bg-ink text-(--rail-surface)">
    <Cloud size={9} strokeWidth={3} />
  </span>;
  const Icon = place.server ? Server : place.named ? Laptop : null;
  if (!Icon) return null;
  return <span aria-hidden="true" data-rail-server={place.server ? "" : undefined} data-rail-local={place.server ? undefined : ""}
    className="pointer-events-none absolute -bottom-1 -right-1 grid size-3 place-items-center rounded-full border border-hairline bg-(--rail-surface) text-ink-secondary">
    <Icon size={7} strokeWidth={2.25} />
  </span>;
}

/** A place's menu opens where it was asked for: beside its tile, or its row past eight. */
type MenuAt = { place: RailPlace; from: HTMLElement };
/** The right-click (or the keyboard's menu key) on a place with a colour to show, or one to remove from the list, opens its
 * menu; elsewhere, nothing. */
const menuOpener = (place: RailPlace, onMenu: (at: MenuAt) => void) => (event: ReactMouseEvent<HTMLElement>) => {
  event.preventDefault();
  if (place.paint || place.removable || place.together !== undefined) onMenu({ place, from: event.currentTarget });
};

/** How far down the rail an element of it sits, in the rail's own units (offsets, not the screen's: the rail's page
 * takes out the zoom it shares with this app's page). */
export function topWithin(element: HTMLElement, rail: HTMLElement): number {
  let top = 0;
  for (let at: HTMLElement | null = element; at && at !== rail; at = at.offsetParent as HTMLElement | null) top += at.offsetTop;
  for (let up = element.parentElement; up && up !== rail; up = up.parentElement) top -= up.scrollTop;
  return top;
}

/** Where a place's menu opens: beside the tile or row it was asked from (measured now), within the rail. */
const menuTop = (nav: HTMLElement | null, from: HTMLElement | null): number =>
  (nav && from ? Math.max(8, Math.min(topWithin(from, nav) - 6, nav.clientHeight - 200)) : 8);

/** A place's tile: its mark, with a pill on the rail's edge for the place on screen (a short one on hover), and its dots,
 * badge and progress round it, all inside the rail. */
function PlaceTile({ place, canPair, pending, onOpen, onMenu }: { place: RailPlace; canPair: boolean; pending: boolean; onOpen: (place: RailPlace) => void; onMenu: (at: MenuAt) => void }) {
  const label = placeLabel(place), acts = placeActs(place, canPair);
  return <button type="button" aria-label={tileLabel(place)} title={label} aria-current={place.active ? "page" : undefined} aria-disabled={acts ? undefined : true} aria-busy={pending || undefined}
    data-rail-place={place.id} data-rail-kind={place.kind} data-rail-pending={pending ? "" : undefined} onClick={() => { if (acts) onOpen(place); }} onContextMenu={menuOpener(place, onMenu)}
    className={cn("group/tile relative shrink-0 rounded-[8px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
      !acts && cn("cursor-default", !place.offline && "opacity-75"))}>
    <span aria-hidden="true" data-rail-pill={place.active ? "page" : acts ? "hover" : undefined}
      className={cn("pointer-events-none absolute -left-1.5 top-1/2 w-[3px] -translate-y-1/2 rounded-r-full bg-ink transition-[height,opacity] duration-150 motion-reduce:transition-none",
        place.active ? "h-4" : acts ? "h-2 opacity-0 group-hover/tile:opacity-100" : "hidden")} />
    <PlaceMark place={place} />
    {(place.progress !== undefined || place.settling !== undefined || pending) && <ProgressRing value={place.progress} waiting={place.waiting === true || place.settling !== undefined || pending} />}
    {place.background && <span aria-hidden="true" data-rail-running className="absolute -bottom-1 -right-1 size-2.5 rounded-full border-2 border-(--rail-surface) bg-success" />}
    {place.attention && <span aria-hidden="true" data-rail-dot className="absolute -right-1 -top-1 size-2.5 rounded-full border-2 border-(--rail-surface) bg-danger" />}
    {place.update && !place.attention && <span aria-hidden="true" data-rail-update className="absolute -right-1 -top-1 size-2.5 rounded-full border-2 border-(--rail-surface) bg-accent" />}
    <KindBadge place={place} />
  </button>;
}

export function PlaceMenu({ place, top, onClose, onMakeHome }: { place: RailPlace; top: number; onClose: () => void; onMakeHome: (place: RailPlace) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { (ref.current?.querySelector<HTMLElement>("[data-rail-rename], [role='radio'][tabindex='0']") ?? ref.current?.querySelector<HTMLElement>("[data-rail-remove-ask], [data-rail-make-home-start]"))?.focus(); }, []);
  if (!placeHasSettings(place)) return null;
  return <div ref={ref} role="dialog" aria-label={place.kind === "computer" ? computerName(place) : place.name} data-rail-menu={place.id} className={cn("absolute left-full z-50 ml-2 w-72", MENU_SHEET)} style={{ top }}
    onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); onClose(); } }}>
    <PlaceSettings place={place} onClose={onClose} onMakeHome={onMakeHome} />
  </div>;
}

const rowText = (place: RailPlace) => [placeStatus(place, Date.now()), place.signIn && t("accounts.needsSignIn")].filter(Boolean).join(" · ");

/** Every place, searchable: ⋯ once there are more than RAIL_SHOWN. */
function MorePlaces({ places, canPair, onOpen, onMenu, onClose }: { places: RailPlace[]; canPair: boolean; onOpen: (place: RailPlace) => void; onMenu: (at: MenuAt) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const found = matchingPlaces(places, query);
  const search = t(places.some((place) => place.profile) ? "rail.searchAny" : "rail.search");
  return <div role="dialog" aria-label={search} data-rail-more className={cn("absolute bottom-0 left-full z-50 ml-2 w-64", MENU_SHEET)}
    onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); onClose(); } }}>
    <label className="flex h-8 items-center gap-2 rounded-md bg-ink/[0.05] px-2">
      <Search size={14} aria-hidden="true" className="shrink-0 text-ink-secondary" />
      <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder={search} aria-label={search}
        onKeyDown={(event) => { if (event.key === "Enter" && found[0] && placeActs(found[0], canPair)) { onOpen(found[0]); onClose(); } }}
        className="w-full bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-tertiary" />
    </label>
    <ul className="max-h-72 overflow-y-auto">
      {found.map((place, at) => <li key={place.id}>
        {startsGroup(found, at) && <div data-rail-group className="mt-1 truncate border-t border-hairline/50 px-2 pt-1.5 text-[12px] text-ink-tertiary">{place.kind === "account" ? "" : place.email ?? ""}</div>}
        <button type="button" disabled={!placeActs(place, canPair)} aria-current={place.active ? "page" : undefined} onClick={() => { onOpen(place); onClose(); }}
          aria-label={cloudTile(place) ? t("rail.cloudLabel", { label: rowText(place) }) : undefined}
          onContextMenu={menuOpener(place, (menu) => { onClose(); onMenu(menu); })} className={cn(MENU_ROW, "h-9")}>
          <span className="relative shrink-0"><PlaceMark place={place} size={22} /><KindBadge place={place} /></span>
          <span className="min-w-0 flex-1 truncate">{rowText(place)}</span>
        </button>
      </li>)}
    </ul>
    {found.length === 0 && <p className="px-2 py-1.5 text-[12px] text-ink-tertiary">{t("rail.noMatch")}</p>}
  </div>;
}

/** The place on screen as the rail should mark it: the one just clicked, from that very click, if there is one. */
export const markingClicked = (places: RailPlace[], clicked: string | null): RailPlace[] => (clicked === null ? places
  : places.map(({ active: _active, ...place }) => (place.id === clicked ? { ...place, active: true as const } : place)));

type PlaceClick = { id: string; from: string | null; openNow: boolean };

/** `chrome`: the window's own rail (ChromeRail), drawn whatever the window's width, whose sheets ask main for the whole
 * window while open. Without it, a rail drawn on a page from a list main gave that page: wide windows only. */
export function PlacesRail({ chrome = false }: { chrome?: boolean }) {
  const state = usePlaces();
  const calm = !useAdvancedMode();
  const { capabilities } = useDesktopCapabilities();
  const besideFramed = useBesideFramed();
  const [more, setMore] = useState(false);
  const [adding, setAdding] = useState(false);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ place: RailPlace; top: number } | null>(null);
  const [accounts, setAccounts] = useState<{ adding: string | null; note: string | null } | null>(null);
  const [footMenu, setFootMenu] = useState(false);
  const [homeAsk, setHomeAsk] = useState<RailPlace | null>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // The place last clicked and the one on screen when it was, from the click until main is done with it: another click
  // replaces it at once, whether it goes elsewhere or back to the place on screen.
  const [clicked, setClicked] = useState<PlaceClick | null>(null);
  const lastClick = useRef<PlaceClick | null>(null);
  const clicks = useRef(0);
  const click = (next: PlaceClick | null) => { lastClick.current = next; setClicked(next); };
  // The place last asked for, until main lists it on screen: the one still marked meanwhile can be clicked to stay.
  const asked = useRef<string | null>(null);
  useEffect(() => { if (asked.current && state.places.find((place) => place.id === asked.current)?.active) asked.current = null; }, [state.places]);
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!more && !menu) return;
    const away = (event: MouseEvent) => {
      if (!moreRef.current?.contains(event.target as Node)) setMore(false);
      if (!menuRef.current?.contains(event.target as Node)) setMenu(null);
    };
    window.addEventListener("mousedown", away);
    return () => window.removeEventListener("mousedown", away);
  }, [more, menu]);
  const going = clicked && clicked.id !== clicked.from ? state.places.find((place) => place.id === clicked.id) ?? null : null;
  const veil = chrome && going?.settling === undefined ? going : null;
  const covering = more || adding || connecting !== null || menu !== null || accounts !== null || veil !== null || footMenu || homeAsk !== null;
  useEffect(() => { if (chrome) void window.ogb?.rail?.expand?.(covering)?.catch(() => {}); }, [chrome, covering]);
  const canPair = state.add.link || state.add.address, canAdd = state.add.cloud || canPair || state.add.organization === true || state.add.account === true || state.add.local === true;
  useRailSheetRequests((sheet) => {
    if (!chrome) return;
    if (sheet === "add-place") {
      if (canAdd) { track("rail_add", { step: "opened" }); setAdding(true); }
      return;
    }
    const onScreen = state.places.find((place) => place.active) ?? null;
    if (!placeHasSettings(onScreen)) return;
    const nav = navRef.current;
    setMenu({ place: onScreen, top: menuTop(nav, nav?.querySelector<HTMLElement>(`[data-rail-place="${CSS.escape(onScreen.id)}"]`) ?? null) });
  });
  if (!state.places.length) return null;
  const bridge = window.ogb?.workspaces;
  const open = (place: RailPlace) => {
    if (!place.opens) { if (place.pairs) setConnecting(place.name); return; }
    const openNow = place.settling !== undefined;
    const previous = lastClick.current;
    if (previous?.id === place.id && (!openNow || previous.openNow)) return;
    const onScreen = state.places.find((entry) => entry.active)?.id ?? null;
    if (place.id === onScreen && (asked.current === null || asked.current === place.id)) return;
    asked.current = place.id;
    const mine = ++clicks.current;
    click({ id: place.id, from: onScreen, openNow });
    const done = () => { if (mine === clicks.current) click(null); };
    track("rail_place_opened", { kind: place.kind });
    void Promise.resolve(bridge?.open?.(place.id)).then((said) => {
      done();
      if (!said) return;
      if (said.outcome === "sign-in") setAccounts({ adding: said.email ?? place.email ?? "", note: null });
      else { const note = switchNote(said); if (note) setAccounts({ adding: null, note }); }
    }, done);
  };
  const framed = windowFramed(capabilities), draggable = capabilities.windowChrome !== "native";
  // In a framed window the rail is part of the frame: the window's own rail runs the full height, its top in the frame's
  // top bar (the traffic lights' place), so its places start under that bar. With the frame turned off, or beside a page
  // that doesn't draw it (an older release), they start under the traffic lights on macOS.
  const lights = capabilities.windowChrome === "mac-inset" ? "h-[52px]" : "h-3";
  const above = !framed ? lights : !chrome ? "h-[9px]" : besideFramed ? "h-[37px]" : lights;
  // SAFETY: Electron's -webkit-app-region is not in React's CSSProperties type; the renderer accepts it as an inline style.
  const drag = draggable ? ({ WebkitAppRegion: "drag" } as CSSProperties) : undefined;
  const noDrag = draggable ? ({ WebkitAppRegion: "no-drag" } as CSSProperties) : undefined;
  const places = markingClicked(state.places, clicked?.id ?? null);
  const shown = shownPlaces(places);
  const addLabel = t(state.add.local ? "rail.addAny" : "rail.add");
  const openMenu = ({ place, from }: MenuAt) => setMenu({ place, top: menuTop(navRef.current, from) });
  // The window's own rail paints nothing behind it: the page beside paints its frame colour there, or its sidebar's while
  // it draws no frame (electron/preload.cjs), so the rail and that page are one surface whatever look either wears.
  const surface = chrome ? (besideFramed ? "[--rail-surface:var(--color-frame)]" : "[--rail-surface:var(--color-panel)]")
    : framed ? "bg-frame [--rail-surface:var(--color-frame)]" : "bg-panel [--rail-surface:var(--color-panel)]";
  return <nav ref={navRef} aria-label={t("rail.label")} data-places-rail data-look="rail" style={drag}
    className={cn("relative w-9 shrink-0 flex-col items-center", chrome ? "flex h-full" : "hidden md:flex", surface,
      !framed && cn("border-r", calm ? "border-r-[0.5px] border-edge" : "border-hairline/50"))}>
    <div aria-hidden="true" className={cn(above, "shrink-0")} />
    {/* As wide as the rail, so nothing round a tile is cut off at the sides: a list that scrolls clips its overflow. */}
    <ul className="flex min-h-0 w-full flex-col items-center gap-2 overflow-y-auto py-1" style={noDrag}>
      {shown.map((place, at) => <li key={place.id} className="flex flex-col items-center gap-2">
        {startsGroup(shown, at) && <span role="separator" data-rail-divider className="h-px w-4 bg-hairline" />}
        <PlaceTile place={place} canPair={canPair} pending={place.id === going?.id} onOpen={open} onMenu={openMenu} />
      </li>)}
    </ul>
    <div className="relative mt-2 flex flex-col items-center gap-2 pb-3" style={noDrag} ref={moreRef}>
      {state.places.length > RAIL_SHOWN && <button type="button" aria-label={t("rail.more", { count: state.places.length })} title={t("rail.more", { count: state.places.length })}
        aria-haspopup="dialog" aria-expanded={more} data-rail-more-button onClick={() => setMore(!more)}
        className="grid size-6 place-items-center rounded-[8px] text-ink-secondary hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus aria-expanded:bg-ink/[0.06]">
        <MoreHorizontal size={13} aria-hidden="true" />
      </button>}
      {more && <MorePlaces places={places} canPair={canPair} onOpen={open} onMenu={openMenu} onClose={() => setMore(false)} />}
      {canAdd && <button type="button" aria-label={addLabel} title={addLabel} aria-haspopup="dialog" data-rail-add onClick={() => { track("rail_add", { step: "opened" }); setAdding(true); }}
        className="grid size-6 place-items-center rounded-[8px] border border-dashed border-ink/25 text-ink-secondary hover:border-ink/40 hover:bg-ink/[0.04] hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
        <Plus size={13} aria-hidden="true" />
      </button>}
    </div>
    {chrome && <div data-rail-foot className="mt-auto flex flex-col items-center pb-3 pt-2" style={noDrag}><RailFoot onMenu={setFootMenu} /></div>}
    {/* The list is read again while it is open: the menu shows the place as main lists it now. */}
    {menu && <div ref={menuRef} style={noDrag}>
      <PlaceMenu key={menu.place.id} place={state.places.find((entry) => entry.id === menu.place.id) ?? menu.place} top={menu.top} onClose={() => setMenu(null)}
        onMakeHome={(place) => { setMenu(null); setHomeAsk(place); }} />
    </div>}
    <MakeHomeConfirm id={homeAsk?.id ?? null} name={homeAsk?.name ?? ""} open={homeAsk !== null} onCancel={() => setHomeAsk(null)} onStarted={() => setHomeAsk(null)} />
    {adding && <PlaceAddSheet choices={state.add} places={state.places} onClose={() => setAdding(false)} onAccount={() => { setAdding(false); setAccounts({ adding: "", note: null }); }} />}
    {accounts && <AccountsSheet adding={accounts.adding} note={accounts.note} onClose={() => setAccounts(null)} />}
    {connecting !== null && <PlaceAddSheet choices={state.add} connect={{ name: connecting }} onClose={() => setConnecting(null)} />}
    {veil && <div role="status" data-rail-veil style={drag} className="absolute inset-y-0 left-full z-40 flex w-[calc(100vw-2.25rem)] flex-col items-center justify-center gap-3 bg-panel text-[13px] text-ink-secondary">
      <PlaceMark place={veil} size={40} />
      <span>{state.switching?.id === veil.id && state.switching.waking ? t("homeScreen.waking") : t("homeScreen.openingNamed", { name: veil.kind === "computer" ? computerName(veil) : veil.name })}</span>
    </div>}
  </nav>;
}

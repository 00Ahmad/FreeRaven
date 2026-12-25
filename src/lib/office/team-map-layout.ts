import type { MapComputer } from "../../../shared/map-computer";
import { teamComputersFor } from "../map-computers";
import { orderBots, separateTiles, type CardHeights, type Point, type Tile } from "../team-canvas";
import { compactGeometry } from "../team-canvas-compact";
import { teamGeometry, type TeamGeometry } from "../team-canvas-computers";
import { hubGeometry, isHub } from "../team-canvas-hub";
import { packColumns, placeTeams, type Size } from "../team-canvas-pack";
import type { TeamMapBot, TeamMapSection } from "../team-map";

export interface MapLayoutInput<T extends TeamMapBot> {
  sections: TeamMapSection<T>[];
  /** Only one department is on the map: it goes around its Chief, and no saved place applies. */
  alone: boolean;
  orderOf: (key: string) => string[];
  computers: readonly MapComputer[];
  heightOf: CardHeights;
}

/** Every department with its bots in the person's own order. */
function orderedSections<T extends TeamMapBot>(sections: TeamMapSection<T>[], orderOf: (key: string) => string[]): TeamMapSection<T>[] {
  return sections.map((section) => ({ ...section, chiefs: orderBots(section.chiefs, orderOf(section.key)), members: orderBots(section.members, orderOf(section.key)) }));
}

/** Around the Chief when one department is shown alone, beside its computers when it draws any, else its Chief above the members. */
export function mapGeometries<T extends TeamMapBot>({ sections, alone, orderOf, computers, heightOf }: MapLayoutInput<T>): TeamGeometry[] {
  return orderedSections(sections, orderOf).map((section) => {
    const beside = computers.length
      ? teamGeometry(section, teamComputersFor(section.key, [...section.chiefs, ...section.members].map((bot) => bot.id), computers), heightOf)
      : null;
    if (beside) return beside;
    const [chief, ...others] = section.chiefs;
    return alone && chief && !others.length ? hubGeometry(chief, section.members, heightOf) : compactGeometry(section, heightOf);
  });
}

const TYPICAL_CARD = 208;
const near = (size: number) => Math.round(size / 100) * 100;

/** The column of every department. Worked out from cards of one usual height and a rounded canvas, so neither work
 * moving on nor a small resize ever reshuffles the departments. */
export function mapColumns<T extends TeamMapBot>(input: Omit<MapLayoutInput<T>, "heightOf">, viewport: Size): number[] {
  return packColumns(mapGeometries({ ...input, heightOf: () => TYPICAL_CARD }), { width: near(viewport.width), height: near(viewport.height) });
}

export function mapTiles<T extends TeamMapBot>(sections: TeamMapSection<T>[], geometries: readonly TeamGeometry[], place: {
  alone: boolean;
  columns: readonly number[];
  positions: Record<string, Point>;
  /** The department being dragged. */
  held?: string;
}): Tile[] {
  return separateTiles(placeTeams(sections.map((section) => section.key), geometries, place.columns, place.alone ? {} : place.positions), place.held);
}

/** What the view is fitted to. A card that grows or shrinks as work moves on is not part of it, so a refresh never
 * moves the map. */
export function mapFitKey<T extends TeamMapBot>(sections: TeamMapSection<T>[], geometries: readonly TeamGeometry[], department: string | null, ready: readonly boolean[]): string {
  return JSON.stringify([department, ready, sections.map((section, index) => {
    const geometry = geometries[index];
    return [section.key, section.chiefs.length, section.members.length, geometry.monitors.length, isHub(geometry)];
  })]);
}

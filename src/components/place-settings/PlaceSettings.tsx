import { editLocal, computerName, renamePlace, usePlaces, type RailPlace } from "@/lib/places";
import { PlaceMark } from "../PlaceMark";
import { placeLabel } from "../place-label";
import { MakeHomeRow } from "./MakeHomeRow";
import { ListedColorRow, OfficeColorRow } from "./PlaceColorRow";
import { placeSettingsGroups, type PlaceSettingsRow } from "./place-settings-rows";
import { PlanRow } from "./PlanRow";
import { RemoveLocalRow, RemoveRow } from "./RemoveRows";
import { RenameRow, type RenameOutcome } from "./RenameRow";
import { ShutDownRow } from "./ShutDownRow";
import { TogetherRow } from "./TogetherRow";

const renameOffice = (place: RailPlace) => async (next: string): Promise<RenameOutcome> => {
  const outcome = await editLocal(place.id, { name: next });
  return outcome === "chain" ? "failed" : outcome;
};

function Row({ row, place, others, name, onClose, onMakeHome }: { row: PlaceSettingsRow; place: RailPlace; others: RailPlace[]; name: string; onClose: () => void; onMakeHome: (place: RailPlace) => void }) {
  const office = Boolean(place.profile);
  switch (row) {
    case "rename": return <RenameRow current={name} save={office ? renameOffice(place) : (next) => renamePlace(place.id, next)} onSaved={onClose} />;
    case "color": return office ? <OfficeColorRow place={place} name={name} onSaved={onClose} /> : <ListedColorRow place={place} name={name} onSaved={onClose} />;
    case "plan": return <PlanRow place={place} others={others} />;
    case "together": return <TogetherRow on={place.together === true} />;
    case "makeHome": return <MakeHomeRow place={place} onAsk={onMakeHome} />;
    case "shutDown": return <ShutDownRow place={place} onDone={onClose} />;
    case "remove": return office ? <RemoveLocalRow place={place} onRemoved={onClose} /> : <RemoveRow place={place} onRemoved={onClose} />;
  }
}

export function PlaceSettings({ place, onClose, onMakeHome }: { place: RailPlace; onClose: () => void; onMakeHome: (place: RailPlace) => void }) {
  const others = usePlaces().places;
  const name = place.kind === "computer" ? computerName(place) : place.name;
  return <div data-place-settings={place.id} className="flex flex-col gap-2">
    <div className="flex items-center gap-2.5 px-2 pt-1">
      <PlaceMark place={place} size={32} />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-[14px] font-semibold leading-5 text-ink">{name}</span>
        <span data-place-status className="truncate text-[12px] leading-4 text-ink-secondary">{placeLabel(place)}</span>
      </span>
    </div>
    {placeSettingsGroups(place).map((group) => <div key={group.join(" ")} data-place-settings-group className="flex flex-col gap-0.5 rounded-[10px] bg-ink/[0.04] p-0.5">
      {group.map((row) => <Row key={row} row={row} place={place} others={others} name={name} onClose={onClose} onMakeHome={onMakeHome} />)}
    </div>)}
  </div>;
}

import type { ComponentProps } from "react";

import { ComposerPlusMenu } from "./ComposerPlusMenu";
import { usePlaceMenuItem } from "./PlaceChip";

type PhonePlusProps = Pick<ComponentProps<typeof ComposerPlusMenu>, "onAttach" | "goal" | "teach" | "approval" | "callBotId" | "quiet">;

/** The phone dock's round +, Advanced mode's quiet + under the field, or Simple mode's + inside it. */
type PlusLook = "circle" | "quiet" | "inline";

function PhonePlusWithPlace({ place, look, ...rest }: PhonePlusProps & { look: PlusLook; place: Parameters<typeof usePlaceMenuItem>[0] }) {
  const item = usePlaceMenuItem(place);
  return <ComposerPlusMenu {...rest} extraItems={[item]} circle={look === "circle"} quiet={look === "quiet"} />;
}

/** The + with everything the composer keeps out of sight: attach, Finish together, where the bot works, approval level and call mode. */
export function PhonePlus({ place, quiet, inline, ...rest }: PhonePlusProps & { inline?: boolean; place?: Parameters<typeof usePlaceMenuItem>[0] }) {
  const look: PlusLook = quiet ? "quiet" : inline ? "inline" : "circle";
  return place ? <PhonePlusWithPlace place={place} look={look} {...rest} /> : <ComposerPlusMenu {...rest} circle={look === "circle"} quiet={look === "quiet"} />;
}

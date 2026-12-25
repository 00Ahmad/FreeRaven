import type { OfficeWorkRow } from "../../../../shared/office-work";
import { RAVEN_COLOR_NAMES } from "@/lib/mascot";
import { useStoreSelector } from "@/state/store-select";
import { BotAvatar } from "../../Avatar";

export function OfficeBotAvatar({ row, size }: { row: Pick<OfficeWorkRow, "botId" | "botName">; size: number }) {
  const bot = useStoreSelector((state) => state.bots.find((each) => each.id === row.botId));
  return <BotAvatar bot={bot ?? { name: row.botName, color: RAVEN_COLOR_NAMES[0] }} size={size} animated={false} motion="none" motionKey={0} label="" />;
}

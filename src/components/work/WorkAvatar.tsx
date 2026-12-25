import { memo } from "react";

import { RAVEN_COLOR_NAMES } from "@/lib/mascot";
import { useStoreSelector } from "@/state/store-select";
import { BotAvatar } from "../Avatar";

export const WorkAvatar = memo(function WorkAvatar({ botId, name, size }: { botId: string; name: string; size: number }) {
  const bot = useStoreSelector((state) => state.bots.find((each) => each.id === botId));
  return <BotAvatar bot={bot ?? { name, color: RAVEN_COLOR_NAMES[0] }} size={size} animated={false} motion="none" motionKey={0} label="" />;
});

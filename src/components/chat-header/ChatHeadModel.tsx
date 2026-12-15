import type { CSSProperties } from "react";

import { cn } from "@/lib/cn";
import { isPlaceId } from "@/lib/place-chat";
import type { Bot } from "@/state/store";
import { ModelPicker } from "../ModelPicker";
import { PlacedModelPill } from "../PlacedBotMenu";

export function ChatHeadModel({ bot, folded, className, style }: { bot: Bot; folded: boolean; className?: string; style?: CSSProperties }) {
  return (
    <div data-chathead-model className={cn("flex min-w-0", className)} style={style}>
      {isPlaceId(bot.id) ? <PlacedModelPill bot={bot} /> : <ModelPicker key={bot.threadId} bot={bot} threadId={bot.threadId} quiet folded={folded} />}
    </div>
  );
}

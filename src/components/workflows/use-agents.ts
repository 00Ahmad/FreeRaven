import { useStoreSelector } from "@/state/store-select";

export interface Agent { id: string; name: string }

const sameAgents = (a: Agent[], b: Agent[]) => a.length === b.length && a.every((agent, index) => agent.id === b[index]?.id && agent.name === b[index]?.name);

export function useAgents(): Agent[] {
  return useStoreSelector((state) => state.bots.filter((bot) => !bot.hidden).map((bot) => ({ id: bot.id, name: bot.name })), sameAgents);
}

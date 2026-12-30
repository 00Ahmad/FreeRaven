export interface QaCandidate {
  id: string;
  name: string;
  title?: string;
  section?: string;
  hidden?: boolean;
}

const QA_WORDS = /(^|[^a-z0-9])qa([^a-z0-9]|$)|verif(y|ies|ied|ication|ier|ying)/i;

/** A QA bot: its role (title) or its name says QA or verification. */
export function isQaBot(bot: Pick<QaCandidate, "name" | "title">): boolean {
  return QA_WORDS.test(bot.name) || QA_WORDS.test(bot.title ?? "");
}

/** The department's QA bot, the first in roster order; never `except`, the bot whose work is being checked. "" and an
 * absent section are both General. */
export function qaBotFor<T extends QaCandidate>(bots: readonly T[], section: string | undefined, except?: string): T | undefined {
  const department = section ?? "";
  return bots.find((bot) => !bot.hidden && bot.id !== except && (bot.section ?? "") === department && isQaBot(bot));
}

/** Whether `qaBotFor` can hand this bot work to check: its department's QA bot, or the next one when that bot built it. */
export function checksWork(bots: readonly QaCandidate[], bot: Pick<QaCandidate, "id" | "section">): boolean {
  const first = qaBotFor(bots, bot.section);
  return first !== undefined && (first.id === bot.id || qaBotFor(bots, bot.section, first.id)?.id === bot.id);
}

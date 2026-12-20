import type { StoredDecision } from '../storage/decision-store';
import { relevance } from './keywords';

/** Decisions about a topic, most relevant first, then newest. Superseded ones rank lower. */
export function searchDecisions(
  topic: string,
  decisions: StoredDecision[],
  limit = 10,
): StoredDecision[] {
  const weight = (decision: StoredDecision) =>
    relevance(topic, decision) * (decision.status === 'superseded' ? 0.5 : 1);
  return decisions
    .map((decision) => ({ decision, score: weight(decision) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || b.decision.date.localeCompare(a.decision.date))
    .slice(0, limit)
    .map(({ decision }) => decision);
}

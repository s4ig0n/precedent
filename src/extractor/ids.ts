import { createHash } from 'node:crypto';
import type { SourceDocument } from './document';

/** Raise this when a prompt or parsing change should make unchanged documents be read again. */
const EXTRACTOR_VERSION = 1;

/** Hash of a passage, ignoring differences in case and spacing. */
export function anchorHash(text: string): string {
  return sha256(text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim());
}

/**
 * Stable decision ID. It comes from the source passage and never from model output, whose wording
 * can change between runs. `ordinal` separates several decisions found in one passage.
 */
export function decisionId(sourceKey: string, anchor: string, ordinal: number): string {
  return sha256(JSON.stringify([sourceKey, anchor, ordinal]));
}

export function documentHash(document: SourceDocument): string {
  const blocks = document.blocks.map(({ sourceKey, text, isDecision }) => [
    sourceKey,
    text,
    isDecision,
  ]);
  return sha256(JSON.stringify([EXTRACTOR_VERSION, document.title, blocks]));
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

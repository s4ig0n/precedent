const STOPWORDS = new Set(
  `the and for with that this from into onto over under our your their its are was were will would
  should could can cannot not use used using add adding new all any each every one two only also more
  most than then them they team we us you per via out off but nor yet too very just like make made
  have has had been being does did done doing get got set let lets via about after before when where
  which while who what why how there here such some other same own both few many much may might must
  need needs instead because`.split(/\s+/),
);

/** Significant lowercase words, for matching proposals and decisions by topic. */
export function keywords(text: string): Set<string> {
  const words = text.toLowerCase().match(/[a-z0-9][a-z0-9.+#-]*[a-z0-9+#]|[a-z0-9]/g) ?? [];
  return new Set(words.filter((word) => word.length >= 3 && !STOPWORDS.has(word)));
}

interface Searchable {
  statement: string;
  rationale: string;
  scopeTags: string[];
  sourceTitle: string;
}

/** Terms a decision shares with a text. Tags count even when written as several words. */
export function sharedTerms(text: string, decision: Searchable): string[] {
  const words = keywords(text);
  const lower = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  const tags = decision.scopeTags.filter((tag) => lower.includes(` ${tag.replace(/-/g, ' ')} `));
  const decisionWords = keywords(
    `${decision.statement} ${decision.rationale} ${decision.sourceTitle}`,
  );
  const shared = [...decisionWords].filter((word) => words.has(word) && !tags.includes(word));
  return [...tags, ...shared];
}

/** Higher for more overlap, counting tags three times. Zero means unrelated. */
export function relevance(text: string, decision: Searchable): number {
  const terms = sharedTerms(text, decision);
  const tagCount = terms.filter((term) => decision.scopeTags.includes(term)).length;
  return tagCount * 3 + (terms.length - tagCount);
}

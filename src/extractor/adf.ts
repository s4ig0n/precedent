/** Reads Atlassian Document Format, the body format shared by Confluence pages and Jira comments. */

export interface AdfNode {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string }[];
  content?: AdfNode[];
}

export interface AdfPassage {
  text: string;
  isDecision: boolean;
  mentions: Record<string, string>;
}

// A table row is read as one passage, so that "Decision | Use Postgres" stays together.
const PASSAGE_TYPES = new Set([
  'paragraph',
  'heading',
  'codeBlock',
  'decisionItem',
  'taskItem',
  'tableRow',
]);

export function readAdf(root: AdfNode): AdfPassage[] {
  const passages: AdfPassage[] = [];

  const visit = (node: AdfNode): void => {
    if (!PASSAGE_TYPES.has(node.type)) {
      node.content?.forEach(visit);
      return;
    }
    const mentions: Record<string, string> = {};
    const text = inlineText(node, mentions).replace(/\s+/g, ' ').trim();
    if (!text) return;
    const isDecisionItem = node.type === 'decisionItem';
    const isDecision = isDecisionItem && node.attrs?.state === 'DECIDED';
    passages.push({
      text: isDecisionItem && !isDecision ? `Undecided: ${text}` : text,
      isDecision,
      mentions,
    });
  };

  visit(root);
  return passages;
}

function inlineText(node: AdfNode, mentions: Record<string, string>): string {
  switch (node.type) {
    case 'text': {
      const text = node.text ?? '';
      return node.marks?.some((mark) => mark.type === 'strike') ? `~~${text}~~` : text;
    }
    case 'hardBreak':
      return ' ';
    case 'mention': {
      const name = attribute(node, 'text').replace(/^@/, '');
      const id = attribute(node, 'id');
      if (name && id) mentions[name] = id;
      return `@${name}`;
    }
    case 'date': {
      const date = new Date(Number(attribute(node, 'timestamp')));
      return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
    }
    case 'status':
      return attribute(node, 'text');
    case 'inlineCard':
      return attribute(node, 'url');
    default: {
      const children = (node.content ?? []).map((child) => inlineText(child, mentions));
      if (node.type === 'tableRow') return children.map((cell) => cell.trim()).join(' | ');
      // Inline children already carry their own spacing. Block children need separating.
      const hasBlocks = node.content?.some((child) => child.content !== undefined) ?? false;
      return children.join(hasBlocks ? ' ' : '');
    }
  }
}

function attribute(node: AdfNode, name: string): string {
  const value = node.attrs?.[name];
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

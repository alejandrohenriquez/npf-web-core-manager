import { getChangeInspectPath, getStoryDetailPath } from '../changes/changeFormatters';
import { ConstitutionRuleEntry, normalizeRuleCode } from '../constitution/constitutionRuleIndex';

export interface ReferenceEnricherOptions {
  projectKey?: string;
  rulesByCode?: ReadonlyMap<string, ConstitutionRuleEntry>;
}

export type ReferenceToken =
  | { kind: 'text'; value: string }
  | { kind: 'rule'; value: string; code: string }
  | { kind: 'story'; value: string; key: string; href: string }
  | { kind: 'change'; value: string; key: string; href: string };

interface MdastNode {
  type: string;
  value?: string;
  children?: MdastNode[];
  data?: {
    hName?: string;
    hProperties?: Record<string, unknown>;
    [key: string]: unknown;
  };
}

const PROJECT_KEY_RE = /^[A-Z][A-Z0-9]{1,9}$/;

const EXCLUDED_MDAST_NODE_TYPES = new Set<string>([
  'code',
  'inlineCode',
  'link',
  'linkReference',
  'image',
  'imageReference',
  'definition',
  'html',
]);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function appendTextToken(tokens: ReferenceToken[], text: string): void {
  if (!text) return;
  const last = tokens[tokens.length - 1];
  if (last && last.kind === 'text') {
    last.value += text;
  } else {
    tokens.push({ kind: 'text', value: text });
  }
}

export function tokenizeNpfReferences(
  text: string,
  options: ReferenceEnricherOptions,
): ReferenceToken[] {
  if (!text) return [];

  const normalizedProjectKey = options.projectKey?.trim() || undefined;
  const hasValidProjectKey = Boolean(
    normalizedProjectKey && PROJECT_KEY_RE.test(normalizedProjectKey),
  );
  const rulesByCode = options.rulesByCode;
  const hasRules = Boolean(rulesByCode && rulesByCode.size > 0);

  if (!hasValidProjectKey && !hasRules) {
    return [{ kind: 'text', value: text }];
  }

  const patternParts: string[] = [];
  if (hasRules) {
    patternParts.push('\\[([A-Z][A-Z0-9_-]{0,19})\\]');
  }
  if (hasValidProjectKey && normalizedProjectKey) {
    const escapedKey = escapeRegExp(normalizedProjectKey);
    patternParts.push(
      `(?<![A-Za-z0-9_/.-])(${escapedKey}-\\d+(?:\\.\\d+)?)(?![A-Za-z0-9_/-]|\\.\\d)`,
    );
  }

  const matcher = new RegExp(patternParts.join('|'), 'g');
  const tokens: ReferenceToken[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(matcher)) {
    const matchIndex = match.index ?? 0;
    const fullMatch = match[0];
    if (matchIndex > lastIndex) {
      appendTextToken(tokens, text.slice(lastIndex, matchIndex));
    }

    const ruleGroup = hasRules ? match[1] : undefined;
    const entityGroup = hasRules ? match[2] : match[1];

    if (ruleGroup && rulesByCode) {
      const normalizedCode = normalizeRuleCode(ruleGroup);
      if (rulesByCode.has(normalizedCode)) {
        tokens.push({
          kind: 'rule',
          value: fullMatch,
          code: normalizedCode,
        });
      } else {
        appendTextToken(tokens, fullMatch);
      }
    } else if (entityGroup && normalizedProjectKey) {
      const isChange = entityGroup.includes('.');
      if (isChange) {
        tokens.push({
          kind: 'change',
          value: fullMatch,
          key: entityGroup,
          href: getChangeInspectPath(normalizedProjectKey, {
            id: entityGroup,
            key: entityGroup,
          }),
        });
      } else {
        tokens.push({
          kind: 'story',
          value: fullMatch,
          key: entityGroup,
          href: getStoryDetailPath(normalizedProjectKey, entityGroup),
        });
      }
    } else {
      appendTextToken(tokens, fullMatch);
    }

    lastIndex = matchIndex + fullMatch.length;
  }

  if (lastIndex < text.length) {
    appendTextToken(tokens, text.slice(lastIndex));
  }

  return tokens.length > 0 ? tokens : [{ kind: 'text', value: text }];
}

function visitMdastNode(node: MdastNode, options: ReferenceEnricherOptions): void {
  if (!node || typeof node !== 'object' || EXCLUDED_MDAST_NODE_TYPES.has(node.type)) {
    return;
  }
  if (!Array.isArray(node.children)) {
    return;
  }

  let didTransform = false;
  const nextChildren: MdastNode[] = [];

  for (const child of node.children) {
    if (child.type === 'text' && typeof child.value === 'string') {
      const tokens = tokenizeNpfReferences(child.value, options);
      if (tokens.length === 1 && tokens[0].kind === 'text') {
        nextChildren.push(child);
        continue;
      }

      didTransform = true;
      for (const token of tokens) {
        if (token.kind === 'text') {
          nextChildren.push({ type: 'text', value: token.value });
        } else if (token.kind === 'rule') {
          nextChildren.push({
            type: 'npfRuleRef',
            data: {
              hName: 'npf-rule-ref',
              hProperties: {
                'data-code': token.code,
                'data-label': token.value,
              },
            },
          });
        } else {
          nextChildren.push({
            type: 'npfEntityLink',
            data: {
              hName: 'npf-entity-link',
              hProperties: {
                'data-kind': token.kind,
                'data-key': token.key,
                href: token.href,
              },
            },
            children: [{ type: 'text', value: token.value }],
          });
        }
      }
      continue;
    }

    visitMdastNode(child, options);
    nextChildren.push(child);
  }

  if (didTransform) {
    node.children = nextChildren;
  }
}

export function remarkEnrichNpfReferences(options: ReferenceEnricherOptions) {
  return (tree: MdastNode) => {
    visitMdastNode(tree, options);
  };
}

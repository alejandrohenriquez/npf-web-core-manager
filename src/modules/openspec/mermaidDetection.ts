export interface MermaidDetectionResult {
  isMermaid: boolean;
  directive: string | null;
}

const MERMAID_LANG_TOKEN_RE = /^language-(?:mermaid|mmd)(?:$|[,{:])/i;
const ANY_LANG_TOKEN_RE = /^language-/i;
const INIT_DIRECTIVE_RE = /^%%\{init:/i;

const DIRECTIVE_PATTERNS: ReadonlyArray<{ pattern: RegExp; directive: string }> = [
  { pattern: /^flowchart(?:\s|$)/i, directive: 'flowchart' },
  { pattern: /^graph\s+(?:TB|TD|BT|RL|LR)\b/i, directive: 'graph' },
  { pattern: /^sequenceDiagram(?:\s|$)/, directive: 'sequenceDiagram' },
  { pattern: /^classDiagram(?:-v2)?(?:\s|$)/, directive: 'classDiagram' },
  { pattern: /^stateDiagram(?:-v2)?(?:\s|$)/, directive: 'stateDiagram' },
  { pattern: /^erDiagram(?:\s|$)/, directive: 'erDiagram' },
  { pattern: /^gantt(?:\s|$)/, directive: 'gantt' },
  { pattern: /^pie(?:\s+(?:showData|title\b|")|$)/, directive: 'pie' },
  { pattern: /^gitGraph(?:\s|$)/, directive: 'gitGraph' },
  { pattern: /^mindmap(?:\s|$)/, directive: 'mindmap' },
  { pattern: /^timeline(?:\s|$)/, directive: 'timeline' },
  { pattern: /^xychart-beta(?:\s|$)/, directive: 'xychart-beta' },
];

function extractMermaidDirective(rawSource: string): string | null {
  const cleaned = rawSource.replace(/^\uFEFF/, '');
  const lines = cleaned.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (INIT_DIRECTIVE_RE.test(trimmed)) {
      return 'init';
    }
    if (trimmed.startsWith('%%')) {
      continue;
    }
    for (const entry of DIRECTIVE_PATTERNS) {
      if (entry.pattern.test(trimmed)) {
        return entry.directive;
      }
    }
    return null;
  }

  return null;
}

export function detectMermaidBlock(
  langClass: string,
  meta: string,
  rawSource: string,
): MermaidDetectionResult {
  void meta;
  const tokens = langClass
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean);

  if (tokens.some((token) => MERMAID_LANG_TOKEN_RE.test(token))) {
    return {
      isMermaid: true,
      directive: extractMermaidDirective(rawSource),
    };
  }

  const hasLanguageClass = tokens.some((token) => ANY_LANG_TOKEN_RE.test(token));
  if (hasLanguageClass) {
    return { isMermaid: false, directive: null };
  }

  if (!rawSource.trim()) {
    return { isMermaid: false, directive: null };
  }

  const directive = extractMermaidDirective(rawSource);
  if (directive) {
    return { isMermaid: true, directive };
  }

  return { isMermaid: false, directive: null };
}

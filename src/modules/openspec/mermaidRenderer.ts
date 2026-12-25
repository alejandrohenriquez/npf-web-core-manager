export type MermaidRenderResult =
  | { ok: true; svg: string }
  | { ok: false; errorMessage: string };

interface MermaidRuntime {
  mermaid: typeof import('mermaid').default;
  domPurify: typeof import('dompurify').default;
}

const MERMAID_THEME_VARIABLES = {
  primaryColor: '#eef2ff',
  primaryTextColor: '#1e1b4b',
  primaryBorderColor: '#4f46e5',
  lineColor: '#64748b',
  secondaryColor: '#ecfdf5',
  tertiaryColor: '#f8fafc',
  fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  fontSize: '13px',
};

const FORBID_TAGS = ['script', 'foreignObject', 'iframe', 'object', 'embed'];
const FORBID_ATTR = ['onload', 'onerror', 'onclick', 'onmouseover'];

let runtimePromise: Promise<MermaidRuntime> | null = null;
let renderChain: Promise<void> = Promise.resolve();

async function loadMermaidRuntime(): Promise<MermaidRuntime> {
  if (!runtimePromise) {
    runtimePromise = Promise.all([import('mermaid'), import('dompurify')])
      .then(([mermaidModule, domPurifyModule]) => {
        const mermaid = mermaidModule.default;
        const domPurify = domPurifyModule.default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          suppressErrorRendering: true,
          flowchart: { htmlLabels: false },
          theme: 'base',
          themeVariables: MERMAID_THEME_VARIABLES,
        });
        return { mermaid, domPurify };
      })
      .catch((error) => {
        runtimePromise = null;
        throw error;
      });
  }
  return runtimePromise;
}

function cleanupMermaidTempNodes(safeId: string): void {
  if (typeof document === 'undefined') return;
  for (const tempId of [safeId, `d${safeId}`]) {
    const node = document.getElementById(tempId);
    if (node && node.parentNode) {
      node.parentNode.removeChild(node);
    }
  }
}

export function sanitizeMermaidError(error: unknown): string {
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : 'Error de sintaxis o renderizado en el bloque Mermaid.';
  const cleaned = rawMessage
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0 && !/^at\s+/.test(line));
  if (!cleaned) {
    return 'Error de sintaxis o renderizado en el bloque Mermaid.';
  }
  const normalized = cleaned.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return normalized.length > 180 ? `${normalized.slice(0, 177)}...` : normalized;
}

async function executeRender(source: string, renderId: string): Promise<MermaidRenderResult> {
  const safeId = renderId.replace(/[^A-Za-z0-9_-]/g, '') || 'npf-mermaid-diagram';

  try {
    const { mermaid, domPurify } = await loadMermaidRuntime();
    const parseOk = await mermaid.parse(source, { suppressErrors: true });
    if (!parseOk) {
      return {
        ok: false,
        errorMessage: 'Sintaxis Mermaid inválida.',
      };
    }

    const { svg } = await mermaid.render(safeId, source);
    const sanitized = domPurify.sanitize(svg, {
      USE_PROFILES: { svg: true, svgFilters: true },
      FORBID_TAGS,
      FORBID_ATTR,
    });

    if (!sanitized || !/<svg[\s>]/i.test(sanitized)) {
      return {
        ok: false,
        errorMessage: 'El renderizador no generó un diagrama SVG válido.',
      };
    }

    return { ok: true, svg: sanitized };
  } catch (error) {
    return {
      ok: false,
      errorMessage: sanitizeMermaidError(error),
    };
  } finally {
    cleanupMermaidTempNodes(safeId);
  }
}

export function renderMermaidSvg(source: string, renderId: string): Promise<MermaidRenderResult> {
  const task = renderChain.then(
    () => executeRender(source, renderId),
    () => executeRender(source, renderId),
  );
  renderChain = task.then(
    () => undefined,
    () => undefined,
  );
  return task;
}

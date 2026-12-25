import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, Check, Code2, Copy, Loader2, Network } from 'lucide-react';
import { renderMermaidSvg } from './mermaidRenderer';

interface MermaidDiagramBlockProps {
  source: string;
  directive?: string | null;
}

type RenderStatus = 'loading' | 'ready' | 'error';
type ViewMode = 'diagram' | 'code';

let mermaidInstanceCounter = 0;

function buildSafeRenderId(reactId: string): string {
  mermaidInstanceCounter += 1;
  const sanitized = reactId.replace(/[^A-Za-z0-9_-]/g, '');
  return `npf-mermaid-${sanitized || 'block'}-${mermaidInstanceCounter}`;
}

export const MermaidDiagramBlock: React.FC<MermaidDiagramBlockProps> = ({
  source,
  directive,
}) => {
  const reactId = useId();
  const [status, setStatus] = useState<RenderStatus>('loading');
  const [viewMode, setViewMode] = useState<ViewMode>('diagram');
  const [sanitizedSvg, setSanitizedSvg] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const renderId = buildSafeRenderId(reactId);

    setStatus('loading');
    setSanitizedSvg('');
    setErrorMessage('');

    void renderMermaidSvg(source, renderId)
      .then((result) => {
        if (cancelled) return;
        if (result.ok) {
          setSanitizedSvg(result.svg);
          setStatus('ready');
        } else {
          setErrorMessage(result.errorMessage);
          setStatus('error');
        }
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMessage('Error inesperado al renderizar el bloque Mermaid.');
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [source, reactId]);

  const scheduleCopyReset = () => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyState('idle');
      copyTimerRef.current = null;
    }, 2000);
  };

  const handleCopy = async () => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(source);
      setCopyState('copied');
      scheduleCopyReset();
    } catch {
      setCopyState('error');
      scheduleCopyReset();
    }
  };

  const chipLabel = directive || 'mermaid';
  const showSourceBlock = status === 'error' || viewMode === 'code';

  return (
    <div
      data-container="mermaid-diagram-block"
      className="not-prose my-3 rounded-lg border border-indigo-200 bg-white overflow-hidden shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-indigo-50/90 border-b border-indigo-200/80 text-[11px] font-medium text-indigo-950">
        <div className="flex items-center gap-2 min-w-0">
          <Network className="w-3.5 h-3.5 text-indigo-600 shrink-0" aria-hidden="true" />
          <span>Diagrama Mermaid</span>
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white text-indigo-700 border border-indigo-200/80">
            {chipLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Vista del diagrama Mermaid"
            className="inline-flex rounded-md bg-indigo-100/90 p-0.5 text-[11px]"
          >
            <button
              type="button"
              disabled={status === 'error'}
              aria-pressed={viewMode === 'diagram' && status !== 'error'}
              onClick={() => setViewMode('diagram')}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded transition ${
                status === 'error'
                  ? 'text-indigo-400 cursor-not-allowed'
                  : viewMode === 'diagram'
                    ? 'bg-white text-indigo-900 shadow-sm font-semibold'
                    : 'text-indigo-700 hover:text-indigo-950'
              }`}
            >
              <span>Diagrama</span>
            </button>
            <button
              type="button"
              aria-pressed={showSourceBlock}
              onClick={() => setViewMode('code')}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded transition ${
                showSourceBlock
                  ? 'bg-white text-indigo-900 shadow-sm font-semibold'
                  : 'text-indigo-700 hover:text-indigo-950'
              }`}
            >
              <Code2 className="w-3 h-3" aria-hidden="true" />
              <span>Código</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              void handleCopy();
            }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-indigo-200 bg-white text-[11px] font-medium text-indigo-800 hover:bg-indigo-100/60 transition"
          >
            {copyState === 'copied' ? (
              <>
                <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                <span className="text-emerald-700">Copiado</span>
              </>
            ) : copyState === 'error' ? (
              <>
                <AlertTriangle className="w-3 h-3 text-amber-600" aria-hidden="true" />
                <span className="text-amber-700">Error al copiar</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" aria-hidden="true" />
                <span>Copiar</span>
              </>
            )}
          </button>
        </div>
      </div>

      {status === 'error' && (
        <div
          role="alert"
          className="flex items-start gap-2 px-3 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-900"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0">
            <span className="font-medium">
              No se pudo renderizar el diagrama Mermaid. Se muestra el código fuente.
            </span>
            {errorMessage && (
              <span className="ml-1 text-amber-800 font-mono text-[11px] break-words">
                {errorMessage}
              </span>
            )}
          </div>
        </div>
      )}

      {showSourceBlock ? (
        <div
          data-container="mermaid-source-block"
          className="bg-slate-950 overflow-hidden"
        >
          <div className="flex items-center justify-between px-3 py-1 bg-indigo-950/90 border-b border-indigo-900/70 text-[10px] font-medium text-indigo-100">
            <span>Diagrama Mermaid (fuente)</span>
            <span className="font-mono text-indigo-300">{chipLabel}</span>
          </div>
          <pre className="p-3.5 text-xs font-mono text-slate-100 overflow-x-auto leading-relaxed whitespace-pre">
            {source}
          </pre>
        </div>
      ) : status === 'loading' ? (
        <div className="flex items-center justify-center gap-2 py-6 px-4 text-xs text-slate-500 bg-slate-50/60">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-600" aria-hidden="true" />
          <span>Renderizando diagrama...</span>
        </div>
      ) : (
        <div
          className="flex justify-center overflow-x-auto bg-white p-4"
          dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
        />
      )}
    </div>
  );
};

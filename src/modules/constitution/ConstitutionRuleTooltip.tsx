import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useConstitutionReferences } from './ConstitutionReferenceProvider';
import {
  ConstitutionRuleEntry,
  formatRuleDescriptionPreview,
  normalizeRuleCode,
} from './constitutionRuleIndex';

export interface ConstitutionRuleTooltipProps {
  code: string;
  label?: string;
  projectKey?: string;
  rulesByCode?: ReadonlyMap<string, ConstitutionRuleEntry>;
  variant?: 'inline' | 'chip';
  className?: string;
}

interface TooltipCoords {
  top: number;
  left: number;
}

const CLOSE_DELAY_MS = 120;
const VIEWPORT_MARGIN_PX = 8;
const TRIGGER_OFFSET_PX = 8;
const DEFAULT_TOOLTIP_WIDTH_PX = 320;
const ESTIMATED_TOOLTIP_HEIGHT_PX = 210;

const DEFAULT_CHIP_FALLBACK_CLASS =
  'font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200';

const DEFAULT_CHIP_TRIGGER_CLASS =
  'font-mono text-[11px] font-semibold px-2 py-0.5 rounded border cursor-pointer transition hover:brightness-95 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1';

const DEFAULT_INLINE_TRIGGER_CLASS =
  'inline font-mono text-[0.9em] font-semibold px-1 py-0.2 rounded border cursor-pointer transition hover:brightness-95 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1 align-baseline';

function computeTooltipCoords(
  triggerRect: DOMRect,
  tooltipWidth: number,
  tooltipHeight: number,
): TooltipCoords {
  const vw = window.innerWidth || 1024;
  const vh = window.innerHeight || 768;
  const width = Math.min(tooltipWidth, Math.max(200, vw - VIEWPORT_MARGIN_PX * 2));

  let left = triggerRect.left;
  if (left + width > vw - VIEWPORT_MARGIN_PX) {
    left = vw - width - VIEWPORT_MARGIN_PX;
  }
  if (left < VIEWPORT_MARGIN_PX) {
    left = VIEWPORT_MARGIN_PX;
  }

  const spaceBelow = vh - triggerRect.bottom;
  const placeAbove =
    spaceBelow < tooltipHeight + TRIGGER_OFFSET_PX + VIEWPORT_MARGIN_PX &&
    triggerRect.top > spaceBelow;

  let top = placeAbove
    ? triggerRect.top - tooltipHeight - TRIGGER_OFFSET_PX
    : triggerRect.bottom + TRIGGER_OFFSET_PX;

  if (top + tooltipHeight > vh - VIEWPORT_MARGIN_PX) {
    top = vh - tooltipHeight - VIEWPORT_MARGIN_PX;
  }
  if (top < VIEWPORT_MARGIN_PX) {
    top = VIEWPORT_MARGIN_PX;
  }

  return { top: Math.round(top), left: Math.round(left) };
}

export const ConstitutionRuleTooltip: React.FC<ConstitutionRuleTooltipProps> = ({
  code,
  label,
  projectKey: propProjectKey,
  rulesByCode: propRulesByCode,
  variant = 'inline',
  className,
}) => {
  const context = useConstitutionReferences();
  const effectiveProjectKey = propProjectKey?.trim() || context.projectKey;
  const effectiveRules = propRulesByCode ?? context.rulesByCode;

  const normalizedCode = normalizeRuleCode(code);
  const entry = normalizedCode ? effectiveRules.get(normalizedCode) : undefined;

  const tooltipId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<TooltipCoords>({ top: VIEWPORT_MARGIN_PX, left: VIEWPORT_MARGIN_PX });

  const cancelClose = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closeNow = useCallback(() => {
    cancelClose();
    setIsOpen(false);
  }, [cancelClose]);

  const scheduleClose = useCallback(() => {
    cancelClose();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setIsOpen(false);
    }, CLOSE_DELAY_MS);
  }, [cancelClose]);

  const openTooltip = useCallback(() => {
    cancelClose();
    if (triggerRef.current) {
      setCoords(
        computeTooltipCoords(
          triggerRef.current.getBoundingClientRect(),
          DEFAULT_TOOLTIP_WIDTH_PX,
          ESTIMATED_TOOLTIP_HEIGHT_PX,
        ),
      );
    }
    setIsOpen(true);
  }, [cancelClose]);

  useEffect(() => {
    return () => {
      cancelClose();
    };
  }, [cancelClose]);

  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current || !tooltipRef.current) return;
    const triggerRect = triggerRef.current.getBoundingClientRect();
    const tooltipRect = tooltipRef.current.getBoundingClientRect();
    setCoords(
      computeTooltipCoords(
        triggerRect,
        tooltipRect.width || DEFAULT_TOOLTIP_WIDTH_PX,
        tooltipRect.height || ESTIMATED_TOOLTIP_HEIGHT_PX,
      ),
    );
  }, [isOpen, entry?.code]);

  useEffect(() => {
    if (!isOpen) return;

    const handleDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeNow();
      }
    };

    const handleDismissOnViewportChange = () => {
      closeNow();
    };

    document.addEventListener('keydown', handleDocumentKeyDown);
    window.addEventListener('scroll', handleDismissOnViewportChange, true);
    window.addEventListener('resize', handleDismissOnViewportChange);

    return () => {
      document.removeEventListener('keydown', handleDocumentKeyDown);
      window.removeEventListener('scroll', handleDismissOnViewportChange, true);
      window.removeEventListener('resize', handleDismissOnViewportChange);
    };
  }, [isOpen, closeNow]);

  if (!entry || !effectiveProjectKey) {
    const fallbackText = label ?? code;
    if (variant === 'chip') {
      return <span className={className || DEFAULT_CHIP_FALLBACK_CLASS}>{fallbackText}</span>;
    }
    return className ? <span className={className}>{fallbackText}</span> : <>{fallbackText}</>;
  }

  const triggerText = label ?? (variant === 'chip' ? code : entry.displayCode);
  const triggerClasses = [
    variant === 'chip' ? DEFAULT_CHIP_TRIGGER_CLASS : DEFAULT_INLINE_TRIGGER_CLASS,
    entry.badgeClass,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const handleBlur = (event: React.FocusEvent<HTMLElement>) => {
    const related = event.relatedTarget as Node | null;
    if (
      related &&
      (triggerRef.current?.contains(related) || tooltipRef.current?.contains(related))
    ) {
      return;
    }
    scheduleClose();
  };

  const descriptionPreview = formatRuleDescriptionPreview(entry.description);
  const constitutionHref = `/projects/${encodeURIComponent(effectiveProjectKey)}/constitution`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-describedby={isOpen ? tooltipId : undefined}
        className={triggerClasses}
        onMouseEnter={openTooltip}
        onMouseLeave={scheduleClose}
        onFocus={openTooltip}
        onBlur={handleBlur}
        onClick={(event) => {
          event.stopPropagation();
          cancelClose();
          if (isOpen) {
            setIsOpen(false);
          } else {
            openTooltip();
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            closeNow();
            return;
          }
          if (event.key === 'Enter' || event.key === ' ') {
            event.stopPropagation();
          }
        }}
      >
        {triggerText}
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            data-container="constitution-rule-tooltip"
            style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
            className="fixed z-50 w-80 max-w-[calc(100vw-1rem)] rounded-lg border border-slate-200 bg-white p-3.5 text-left shadow-xl text-slate-800 space-y-2"
            onMouseEnter={cancelClose}
            onMouseLeave={scheduleClose}
            onFocus={cancelClose}
            onBlur={handleBlur}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === 'Escape') {
                event.preventDefault();
                closeNow();
              }
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`font-mono text-[11px] font-bold px-1.5 py-0.5 rounded border ${entry.badgeClass}`}
              >
                {entry.displayCode}
              </span>
              <span
                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full border ${entry.badgeClass}`}
              >
                {entry.categoryLabel}
              </span>
            </div>

            <div className="text-xs font-bold text-slate-900 leading-snug">{entry.title}</div>

            {descriptionPreview && (
              <p className="text-[11px] text-slate-600 leading-relaxed whitespace-pre-line max-h-40 overflow-y-auto">
                {descriptionPreview}
              </p>
            )}

            <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2">
              {entry.section ? (
                <span className="text-[10px] text-slate-400 truncate">{entry.section}</span>
              ) : (
                <span />
              )}
              <Link
                to={constitutionHref}
                onClick={(event) => {
                  event.stopPropagation();
                  closeNow();
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 shrink-0"
              >
                <span>Ver en Constitución</span>
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </Link>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};

export interface ConstitutionRuleChipProps
  extends Omit<ConstitutionRuleTooltipProps, 'variant'> {}

export const ConstitutionRuleChip: React.FC<ConstitutionRuleChipProps> = (props) => (
  <ConstitutionRuleTooltip {...props} variant="chip" />
);

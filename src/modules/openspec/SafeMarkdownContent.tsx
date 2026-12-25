import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import ReactMarkdown, { Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useConstitutionReferences } from '../constitution/ConstitutionReferenceProvider';
import { ConstitutionRuleEntry } from '../constitution/constitutionRuleIndex';
import { ConstitutionRuleTooltip } from '../constitution/ConstitutionRuleTooltip';
import { resolveSafeExternalUrl } from '../notifications/notificationUtils';
import { detectMermaidBlock } from './mermaidDetection';
import { MermaidDiagramBlock } from './MermaidDiagramBlock';
import { remarkEnrichNpfReferences } from './referenceEnricher';

export type MarkdownDensity = 'default' | 'compact';

interface SafeMarkdownContentProps {
  content: string;
  className?: string;
  density?: MarkdownDensity;
  projectKey?: string;
  rulesByCode?: ReadonlyMap<string, ConstitutionRuleEntry>;
}

interface NpfRuleRefComponentProps {
  'data-code'?: string;
  'data-label'?: string;
  dataCode?: string;
  dataLabel?: string;
}

interface NpfEntityLinkComponentProps {
  href?: string;
  children?: React.ReactNode;
}

type ExtendedMarkdownComponents = Components & {
  'npf-rule-ref': React.FC<NpfRuleRefComponentProps>;
  'npf-entity-link': React.FC<NpfEntityLinkComponentProps>;
};

interface HastCodeNode {
  tagName?: string;
  data?: {
    meta?: unknown;
  };
  properties?: {
    className?: unknown;
  };
}

interface HastPreNode {
  children?: HastCodeNode[];
}

const SAFE_FRAGMENT_RE = /^#[^\s\u0000-\u001f\u007f]+$/;

function extractCodeText(node: React.ReactNode): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractCodeText).join('');
  if (React.isValidElement(node) && node.props) {
    return extractCodeText((node.props as { children?: React.ReactNode }).children);
  }
  return '';
}

function extractMetaFromPreNode(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const preNode = node as HastPreNode;
  const codeNode = Array.isArray(preNode.children) ? preNode.children[0] : undefined;
  const rawMeta = codeNode?.data?.meta;
  return typeof rawMeta === 'string' ? rawMeta : '';
}

export const SafeMarkdownContent: React.FC<SafeMarkdownContentProps> = ({
  content,
  className = '',
  density = 'default',
  projectKey: propProjectKey,
  rulesByCode: propRulesByCode,
}) => {
  const context = useConstitutionReferences();
  const effectiveProjectKey = propProjectKey?.trim() || context.projectKey;
  const effectiveRules = propRulesByCode ?? context.rulesByCode;

  const isCompact = density === 'compact';
  const rootClassName = [
    'npf-markdown',
    isCompact ? 'npf-markdown--compact' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const remarkPlugins = useMemo<React.ComponentProps<typeof ReactMarkdown>['remarkPlugins']>(() => {
    const hasEnrich = Boolean(effectiveProjectKey || effectiveRules.size > 0);
    if (!hasEnrich) {
      return [remarkGfm];
    }
    return [
      remarkGfm,
      [
        remarkEnrichNpfReferences,
        {
          projectKey: effectiveProjectKey,
          rulesByCode: effectiveRules,
        },
      ],
    ];
  }, [effectiveProjectKey, effectiveRules]);

  const components = useMemo<ExtendedMarkdownComponents>(() => ({
          h1: ({ children }) => (
            <h1
              className={
                isCompact
                  ? 'text-base font-bold text-slate-900 mt-4 mb-2 pb-1.5 border-b border-slate-200'
                  : 'text-lg font-bold text-slate-900 mt-5 mb-2.5 pb-1.5 border-b border-slate-200'
              }
            >
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2
              className={
                isCompact
                  ? 'text-sm font-semibold text-slate-900 mt-3.5 mb-1.5 pb-1 border-b border-slate-100'
                  : 'text-base font-semibold text-slate-900 mt-5 mb-2 pb-1 border-b border-slate-100'
              }
            >
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3
              className={
                isCompact
                  ? 'text-xs font-semibold text-slate-900 mt-3 mb-1'
                  : 'text-sm font-semibold text-slate-900 mt-4 mb-1.5'
              }
            >
              {children}
            </h3>
          ),
          h4: ({ children }) => (
            <h4
              className={
                isCompact
                  ? 'text-xs font-medium text-slate-800 mt-3 mb-1'
                  : 'text-sm font-medium text-slate-800 mt-3 mb-1'
              }
            >
              {children}
            </h4>
          ),
          p: ({ children }) => (
            <p className={isCompact ? 'my-1.5 leading-relaxed' : 'my-2.5 leading-relaxed'}>
              {children}
            </p>
          ),
          ul: ({ children }) => (
            <ul
              className={
                isCompact
                  ? 'list-disc pl-5 my-1.5 space-y-0.5'
                  : 'list-disc pl-5 my-2 space-y-1'
              }
            >
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol
              className={
                isCompact
                  ? 'list-decimal pl-5 my-1.5 space-y-0.5'
                  : 'list-decimal pl-5 my-2 space-y-1'
              }
            >
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote
              className={
                isCompact
                  ? 'border-l-4 border-indigo-300 bg-slate-50/80 pl-3.5 pr-3 py-1.5 my-2 text-slate-600 rounded-r-md'
                  : 'border-l-4 border-indigo-300 bg-slate-50/80 pl-3.5 pr-3 py-2 my-3 text-slate-600 rounded-r-md'
              }
            >
              {children}
            </blockquote>
          ),
          hr: () => (
            <hr className={isCompact ? 'my-3 border-t border-slate-200' : 'my-4 border-t border-slate-200'} />
          ),
          code: ({ className: codeClassName, children }) => {
            const isLangBlock =
              typeof codeClassName === 'string' && /\blanguage-/.test(codeClassName);
            if (isLangBlock) {
              return <code className={codeClassName}>{children}</code>;
            }
            return (
              <code
                className={[
                  codeClassName,
                  'font-mono text-[0.875em] px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200/80',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {children}
              </code>
            );
          },
          table: ({ children }) => (
            <div
              data-container="markdown-table-wrapper"
              className="my-3 overflow-x-auto rounded-lg border border-slate-200"
            >
              <table className="w-full border-collapse text-left text-xs">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-slate-100/90">{children}</thead>,
          tr: ({ children }) => (
            <tr className="even:bg-slate-50/60 hover:bg-indigo-50/30 transition-colors">
              {children}
            </tr>
          ),
          th: ({ children }) => (
            <th className="border border-slate-200 px-3 py-2 font-semibold text-slate-800 align-top">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border border-slate-200 px-3 py-2 text-slate-700 align-top">
              {children}
            </td>
          ),
          a: ({ href, children }) => {
            if (typeof href === 'string' && SAFE_FRAGMENT_RE.test(href)) {
              return (
                <a
                  href={href}
                  className="text-indigo-600 underline underline-offset-2 hover:text-indigo-800"
                >
                  {children}
                </a>
              );
            }
            const safeUrl = resolveSafeExternalUrl(href);
            if (safeUrl) {
              return (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-600 underline underline-offset-2 hover:text-indigo-800"
                >
                  {children}
                </a>
              );
            }
            return (
              <span
                className="text-slate-600 underline decoration-dotted decoration-slate-300"
                title="Enlace no navegable en la consola web"
              >
                {children}
              </span>
            );
          },
          pre: ({ node, children }) => {
            const childArray = React.Children.toArray(children);
            const firstChild = childArray[0];
            if (React.isValidElement(firstChild)) {
              const childProps = firstChild.props as {
                className?: string;
                children?: React.ReactNode;
              };
              const fullClass = typeof childProps.className === 'string' ? childProps.className : '';
              const langTokens = fullClass
                .split(/\s+/)
                .filter((token) => /^language-/i.test(token))
                .join(' ');
              const meta = extractMetaFromPreNode(node);
              const rawSource = extractCodeText(childProps.children).replace(/\n$/, '');
              const detection = detectMermaidBlock(langTokens, meta, rawSource);

              if (detection.isMermaid) {
                return (
                  <MermaidDiagramBlock source={rawSource} directive={detection.directive} />
                );
              }

              return (
                <pre className="my-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs p-3.5 overflow-x-auto leading-relaxed">
                  <code
                    className={[langTokens, 'bg-transparent border-0 p-0 text-inherit font-mono']
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {childProps.children}
                  </code>
                </pre>
              );
            }

            return (
              <pre className="my-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs p-3.5 overflow-x-auto leading-relaxed">
                {children}
              </pre>
            );
          },
          'npf-rule-ref': (props) => {
            const code = props['data-code'] ?? props.dataCode ?? '';
            const label = props['data-label'] ?? props.dataLabel;
            return (
              <ConstitutionRuleTooltip
                code={code}
                label={label}
                projectKey={effectiveProjectKey}
                rulesByCode={effectiveRules}
              />
            );
          },
          'npf-entity-link': ({ href, children }) => {
            if (typeof href === 'string' && href.startsWith('/projects/')) {
              return (
                <Link
                  to={href}
                  onClick={(event) => event.stopPropagation()}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.stopPropagation();
                    }
                  }}
                  className="text-indigo-600 underline underline-offset-2 hover:text-indigo-800"
                >
                  {children}
                </Link>
              );
            }
            return <span>{children}</span>;
          },
  }), [isCompact, effectiveProjectKey, effectiveRules]);

  return (
    <div className={rootClassName}>
      <ReactMarkdown remarkPlugins={remarkPlugins} components={components}>
        {content}
      </ReactMarkdown>
    </div>
  );
};

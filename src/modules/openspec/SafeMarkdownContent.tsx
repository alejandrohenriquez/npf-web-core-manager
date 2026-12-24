import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface SafeMarkdownContentProps {
  content: string;
  className?: string;
}

function extractCodeText(node: React.ReactNode): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractCodeText).join('');
  if (React.isValidElement(node) && node.props) {
    return extractCodeText((node.props as { children?: React.ReactNode }).children);
  }
  return '';
}

export const SafeMarkdownContent: React.FC<SafeMarkdownContentProps> = ({
  content,
  className = 'prose prose-slate prose-sm max-w-none',
}) => {
  return (
    <div className={className}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          pre: ({ children }) => {
            const childArray = React.Children.toArray(children);
            const firstChild = childArray[0];
            if (React.isValidElement(firstChild)) {
              const childProps = firstChild.props as {
                className?: string;
                children?: React.ReactNode;
              };
              const langClass = typeof childProps.className === 'string' ? childProps.className : '';
              if (/\blanguage-mermaid\b/i.test(langClass)) {
                const rawSource = extractCodeText(childProps.children).replace(/\n$/, '');
                return (
                  <div
                    data-container="mermaid-source-block"
                    className="not-prose my-3 rounded-lg border border-indigo-200 bg-slate-950 overflow-hidden"
                  >
                    <div className="flex items-center justify-between px-3 py-1.5 bg-indigo-950/90 border-b border-indigo-900/70 text-[11px] font-medium text-indigo-100">
                      <span>Diagrama Mermaid (fuente)</span>
                      <span className="font-mono text-[10px] text-indigo-300">mermaid</span>
                    </div>
                    <pre className="p-3.5 text-xs font-mono text-slate-100 overflow-x-auto leading-relaxed whitespace-pre">
                      {rawSource}
                    </pre>
                  </div>
                );
              }
            }
            return (
              <pre className="rounded-lg bg-slate-900 text-slate-100 font-mono text-xs p-3.5 overflow-x-auto">
                {children}
              </pre>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SafeMarkdownContent } from '../SafeMarkdownContent';
import { renderMermaidSvg } from '../mermaidRenderer';

vi.mock('../mermaidRenderer', () => ({
  renderMermaidSvg: vi.fn(),
}));

const mockedRenderMermaid = vi.mocked(renderMermaidSvg);

describe('SafeMarkdownContent', () => {
  beforeEach(() => {
    mockedRenderMermaid.mockReset();
  });

  it('applies typography hierarchy, spacing, nested lists, blockquote, inline code, hr, and compact density', () => {
    const md = [
      '# Titulo H1',
      '## Titulo H2',
      '### Titulo H3',
      '#### Titulo H4',
      '',
      'Parrafo con `codigo inline`.',
      '',
      '- Item 1',
      '  - Subitem 1.1',
      '',
      '1. Paso 1',
      '2. Paso 2',
      '',
      '> Cita destacada',
      '',
      '---',
      '',
      '```ts',
      'const total = 42;',
      '```',
    ].join('\n');

    const { container, rerender } = render(
      <SafeMarkdownContent content={md} className="custom-extra" />,
    );

    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveClass('npf-markdown', 'custom-extra');
    expect(root).not.toHaveClass('npf-markdown--compact');

    expect(screen.getByRole('heading', { level: 1, name: 'Titulo H1' })).toHaveClass(
      'text-lg',
      'font-bold',
      'border-b',
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Titulo H2' })).toHaveClass(
      'text-base',
      'font-semibold',
    );
    expect(screen.getByRole('heading', { level: 3, name: 'Titulo H3' })).toHaveClass(
      'text-sm',
      'font-semibold',
    );
    expect(screen.getByRole('heading', { level: 4, name: 'Titulo H4' })).toHaveClass(
      'text-sm',
      'font-medium',
    );

    const lists = container.querySelectorAll('ul');
    expect(lists[0]).toHaveClass('list-disc', 'pl-5');
    expect(container.querySelector('ol')).toHaveClass('list-decimal', 'pl-5');
    expect(container.querySelector('blockquote')).toHaveClass('border-l-4', 'border-indigo-300');
    expect(container.querySelector('hr')).toHaveClass('border-t', 'border-slate-200');

    const inlineCode = screen.getByText('codigo inline');
    expect(inlineCode).toHaveClass('bg-slate-100', 'font-mono');

    const blockCode = screen.getByText('const total = 42;');
    expect(blockCode).toHaveClass('bg-transparent', 'border-0', 'p-0');
    expect(blockCode).not.toHaveClass('bg-slate-100');

    rerender(<SafeMarkdownContent content={md} density="compact" />);
    const compactRoot = container.firstElementChild as HTMLElement;
    expect(compactRoot).toHaveClass('npf-markdown', 'npf-markdown--compact');
    expect(screen.getByText(/Parrafo con/).closest('p')).toHaveClass('my-1.5');
  });

  it('wraps GFM tables in scrollable bordered wrapper with shaded semibold headers', () => {
    const md = [
      '| Campo | Tipo |',
      '| :--- | :--- |',
      '| `key` | `string` |',
      '| `phase` | `enum` |',
    ].join('\n');

    const { container } = render(<SafeMarkdownContent content={md} />);

    const wrapper = container.querySelector(
      '[data-container="markdown-table-wrapper"]',
    ) as HTMLElement;
    expect(wrapper).toBeInTheDocument();
    expect(wrapper).toHaveClass('overflow-x-auto', 'border', 'border-slate-200');

    const table = within(wrapper).getByRole('table');
    expect(table).toHaveClass('border-collapse', 'w-full');
    expect(wrapper.querySelector('thead')).toHaveClass('bg-slate-100/90');

    for (const th of wrapper.querySelectorAll('th')) {
      expect(th).toHaveClass('border', 'border-slate-200', 'font-semibold', 'px-3', 'py-2');
    }
    for (const td of wrapper.querySelectorAll('td')) {
      expect(td).toHaveClass('border', 'border-slate-200', 'px-3', 'py-2');
    }
  });

  it('allows safe http/https and anchor links while neutralizing dangerous URIs, credentials, and relative paths', () => {
    const md = [
      '[Sitio](https://example.com)',
      '[Ancla](#seccion)',
      '[JS](javascript:alert(1))',
      '[Data](data:text/html,<script>alert(1)</script>)',
      '[Cred](https://user:pass@example.com)',
      '[EmptyUser](https://@example.com)',
      '[Rel](../docs/a.md)',
    ].join('\n\n');

    render(<SafeMarkdownContent content={md} />);

    const externalLink = screen.getByRole('link', { name: 'Sitio' });
    expect(externalLink).toHaveAttribute('href', 'https://example.com/');
    expect(externalLink).toHaveAttribute('target', '_blank');
    expect(externalLink).toHaveAttribute('rel', 'noopener noreferrer');

    const anchorLink = screen.getByRole('link', { name: 'Ancla' });
    expect(anchorLink).toHaveAttribute('href', '#seccion');
    expect(anchorLink).not.toHaveAttribute('target');

    for (const unsafeLabel of ['JS', 'Data', 'Cred', 'EmptyUser', 'Rel']) {
      const element = screen.getByText(unsafeLabel);
      expect(element.tagName).toBe('SPAN');
      expect(element).not.toHaveAttribute('href');
      expect(screen.queryByRole('link', { name: unsafeLabel })).not.toBeInTheDocument();
    }
  });

  it('renders tagged and untagged Mermaid blocks lazily, toggles Diagrama/Código, and handles copy success and error', async () => {
    mockedRenderMermaid.mockResolvedValue({
      ok: true,
      svg: '<svg data-testid="rendered-svg"><text>Flow</text></svg>',
    });

    const md = [
      '```mermaid',
      'flowchart LR',
      '  A --> B',
      '```',
      '',
      '```',
      'sequenceDiagram',
      '  Alice->>Bob: Ping',
      '```',
    ].join('\n');

    const user = userEvent.setup();
    const { container } = render(<SafeMarkdownContent content={md} />);

    await waitFor(() => {
      expect(screen.getAllByTestId('rendered-svg')).toHaveLength(2);
    });

    const blocks = container.querySelectorAll('[data-container="mermaid-diagram-block"]');
    expect(blocks).toHaveLength(2);

    const firstBlock = blocks[0] as HTMLElement;
    expect(within(firstBlock).getByText('flowchart')).toBeInTheDocument();
    expect(within(firstBlock).getByRole('button', { name: 'Diagrama' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    const secondBlock = blocks[1] as HTMLElement;
    expect(within(secondBlock).getByText('sequenceDiagram')).toBeInTheDocument();

    // Toggle Diagrama -> Código -> Diagrama
    await user.click(within(firstBlock).getByRole('button', { name: 'Código' }));
    const sourceBlock = firstBlock.querySelector(
      '[data-container="mermaid-source-block"]',
    ) as HTMLElement;
    expect(sourceBlock).toBeInTheDocument();
    expect(within(sourceBlock).getByText(/flowchart LR/)).toBeInTheDocument();

    await user.click(within(firstBlock).getByRole('button', { name: 'Diagrama' }));
    expect(firstBlock.querySelector('[data-container="mermaid-source-block"]')).toBeNull();

    // Copy success
    const writeTextSpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    await user.click(within(firstBlock).getByRole('button', { name: 'Copiar' }));
    expect(writeTextSpy).toHaveBeenCalledWith('flowchart LR\n  A --> B');
    expect(await within(firstBlock).findByText('Copiado')).toBeInTheDocument();

    // Copy failure handled gracefully
    writeTextSpy.mockRejectedValueOnce(new Error('Permission denied'));
    await user.click(within(firstBlock).getByRole('button', { name: 'Copiado' }));
    expect(await within(firstBlock).findByText('Error al copiar')).toBeInTheDocument();
  });

  it('shows non-blocking role=alert and mermaid-source-block fallback on render error without breaking rest of doc', async () => {
    mockedRenderMermaid.mockResolvedValue({
      ok: false,
      errorMessage: 'Sintaxis Mermaid inválida.',
    });

    const md = ['```mermaid', 'flowchart LR', '  A -->>', '```', '', 'Párrafo posterior intacto.'].join(
      '\n',
    );

    const { container } = render(<SafeMarkdownContent content={md} />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/No se pudo renderizar el diagrama Mermaid/i);
    expect(alert).toHaveTextContent('Sintaxis Mermaid inválida.');

    const sourceBlock = container.querySelector(
      '[data-container="mermaid-source-block"]',
    ) as HTMLElement;
    expect(sourceBlock).toBeInTheDocument();
    expect(within(sourceBlock).getByText(/A -->>/)).toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'Diagrama' })).toBeDisabled();
    expect(screen.getByText('Párrafo posterior intacto.')).toBeInTheDocument();
  });
});

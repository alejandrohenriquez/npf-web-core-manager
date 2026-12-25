import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { projectsService } from '../../../services/projectsService';
import { renderMermaidSvg } from '../../openspec/mermaidRenderer';
import { ProjectConstitutionView } from '../ProjectConstitutionView';

vi.mock('../../openspec/mermaidRenderer', () => ({
  renderMermaidSvg: vi.fn(),
}));

const mockedRenderMermaid = vi.mocked(renderMermaidSvg);

describe('ProjectConstitutionView', () => {
  beforeEach(() => {
    mockedRenderMermaid.mockReset();
    mockedRenderMermaid.mockResolvedValue({
      ok: true,
      svg: '<svg data-testid="constitution-mermaid-svg"><text>Arch</text></svg>',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders constitution Markdown through SafeMarkdownContent with bordered tables and Mermaid SVG', async () => {
    const content = [
      '# Constitución NPF',
      '',
      '| Principio | Estado |',
      '| :--- | :--- |',
      '| `[A4]` | Activo |',
      '',
      '```mermaid',
      'flowchart LR',
      '  UI --> API',
      '```',
    ].join('\n');

    vi.spyOn(projectsService, 'getProjectConstitution').mockResolvedValue({
      project_key: 'NPF',
      has_constitution: true,
      repository_name: 'npf-doc-constitution',
      rel_path: 'CONSTITUTION.md',
      content,
      sections: ['Constitución NPF'],
      source_sha256: '1234567890abcdef12345678',
      synced_at: '2026-12-25T12:00:00Z',
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const user = userEvent.setup();

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ProjectConstitutionView projectKey="NPF" />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const svg = await screen.findByTestId('constitution-mermaid-svg');
    expect(svg.closest('[data-container="mermaid-diagram-block"]')).toBeInTheDocument();

    const tableWrapper = container.querySelector(
      '[data-container="markdown-table-wrapper"]',
    ) as HTMLElement;
    expect(tableWrapper).toBeInTheDocument();
    expect(within(tableWrapper).getByText('[A4]')).toBeInTheDocument();
    expect(container.querySelector('.npf-markdown')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Raw' }));
    expect(container.querySelector('pre')).toHaveTextContent('# Constitución NPF');
  });
});

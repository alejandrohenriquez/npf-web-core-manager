import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ApiError } from '../../../services/apiClient';
import { OpenQuestion } from '../../../types';
import { renderMermaidSvg } from '../../openspec/mermaidRenderer';
import { QuestionInteractiveCard } from '../QuestionInteractiveCard';

vi.mock('../../openspec/mermaidRenderer', () => ({
  renderMermaidSvg: vi.fn(),
}));

const mockedRenderMermaid = vi.mocked(renderMermaidSvg);

function makeQuestion(overrides?: Partial<OpenQuestion>): OpenQuestion {
  return {
    id: 'q-1',
    project_id: 'p-1',
    project_key: 'NPF',
    story_id: 's-31',
    story_key: 'NPF-31',
    change_id: 'c-31',
    change_key: 'NPF-31.1',
    repository_name: 'npf-web-core-manager',
    phase: 'DESIGN',
    question_type: 'SINGLE_SELECT',
    question_text: '¿Cómo estructurar los chips?',
    context: 'Impacto en la barra superior.\n\n```mermaid\nflowchart LR\n  A --> B\n```',
    is_blocking: true,
    options: [
      { id: 'opt_a', label: 'Cinco chips', description: 'Incluye DISMISSED', is_recommended: true },
      { id: 'opt_b', label: 'Tres chips', description: 'Legado' },
    ],
    status: 'OPEN',
    asked_by: 'ANTIGRAVITY',
    created_at: '2026-12-24T04:00:00Z',
    applied_files: [],
    ...overrides,
  };
}

function renderCard(
  question: OpenQuestion,
  props?: Partial<React.ComponentProps<typeof QuestionInteractiveCard>>,
) {
  const onAnswer = props?.onAnswer ?? vi.fn().mockResolvedValue(undefined);
  const onDismiss = props?.onDismiss ?? vi.fn().mockResolvedValue(undefined);

  const utils = render(
    <MemoryRouter>
      <QuestionInteractiveCard
        question={question}
        onAnswer={onAnswer}
        onDismiss={onDismiss}
        canAnswer={props?.canAnswer ?? true}
        isArchived={props?.isArchived ?? false}
        isProfileLoading={props?.isProfileLoading ?? false}
      />
    </MemoryRouter>,
  );

  return { ...utils, onAnswer, onDismiss };
}

describe('QuestionInteractiveCard', () => {
  beforeEach(() => {
    mockedRenderMermaid.mockReset();
    mockedRenderMermaid.mockResolvedValue({
      ok: true,
      svg: '<svg data-testid="question-mermaid-svg"><text>Q Flow</text></svg>',
    });
  });

  it('renders readable SPA links, Mermaid SVG safely with toggle/copy, exact recommended badge, and two-step dismiss confirmation', async () => {
    const user = userEvent.setup();
    const { container, onAnswer, onDismiss } = renderCard(makeQuestion());

    expect(screen.getByRole('link', { name: 'NPF' })).toHaveAttribute('href', '/projects/NPF');
    expect(screen.getByRole('link', { name: 'NPF-31' })).toHaveAttribute(
      'href',
      '/projects/NPF/stories/NPF-31',
    );
    expect(screen.getByRole('link', { name: 'NPF-31.1' })).toHaveAttribute(
      'href',
      '/projects/NPF/changes/NPF-31.1',
    );
    expect(screen.getByRole('link', { name: 'npf-web-core-manager' })).toHaveAttribute(
      'href',
      '/projects/NPF/repositories/npf-web-core-manager',
    );

    expect(screen.getByText('DESIGN')).toBeInTheDocument();
    expect(screen.getByText('Bloqueante')).toBeInTheDocument();
    expect(screen.getByText('ANTIGRAVITY')).toBeInTheDocument();
    expect(screen.getByText('Recomendado por Antigravity')).toBeInTheDocument();
    const diagramBlock = (await screen.findByTestId('question-mermaid-svg')).closest(
      '[data-container="mermaid-diagram-block"]',
    ) as HTMLElement;
    expect(diagramBlock).toBeInTheDocument();
    await user.click(within(diagramBlock).getByRole('button', { name: 'Copiar' }));
    expect(await within(diagramBlock).findByText('Copiado')).toBeInTheDocument();
    await user.click(within(diagramBlock).getByRole('button', { name: 'Código' }));
    expect(
      diagramBlock.querySelector('[data-container="mermaid-source-block"]'),
    ).not.toBeNull();

    const radioA = screen.getByRole('radio', { name: /Cinco chips/i });
    expect(radioA).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(onDismiss).not.toHaveBeenCalled();
    expect(container.querySelector('[data-container="question-dismiss-confirm"]')).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(container.querySelector('[data-container="question-dismiss-confirm"]')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Descartar' }));
    await user.click(screen.getByRole('button', { name: 'Confirmar descarte' }));
    await waitFor(() => expect(onDismiss).toHaveBeenCalledWith('q-1'));

    expect(onAnswer).not.toHaveBeenCalled();
  });

  it('prevents empty FREE_TEXT submit and supports MULTI_SELECT checkboxes', async () => {
    const user = userEvent.setup();
    const { onAnswer } = renderCard(
      makeQuestion({
        question_type: 'FREE_TEXT',
        options: [],
      }),
    );

    await user.click(screen.getByRole('button', { name: 'Enviar Respuesta' }));
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/respuesta detallada/i);

    const { onAnswer: onMultiAnswer } = renderCard(
      makeQuestion({
        id: 'q-multi',
        question_type: 'MULTI_SELECT',
        options: [
          { id: 'o1', label: 'Uno', is_recommended: true },
          { id: 'o2', label: 'Dos' },
        ],
      }),
    );
    await user.click(screen.getByRole('checkbox', { name: /Dos/i }));
    const buttons = screen.getAllByRole('button', { name: 'Enviar Respuesta' });
    await user.click(buttons[1]);
    await waitFor(() => expect(onMultiAnswer).toHaveBeenCalledWith('q-multi', ['o1', 'o2'], ''));
  });

  it('preserves draft and renders sanitized question-card-error on 403 or 409', async () => {
    const user = userEvent.setup();
    const onAnswer = vi
      .fn()
      .mockRejectedValueOnce(
        new ApiError(409, 'PROJECT_ARCHIVED_READ_ONLY', 'secret traceback 192.168.31.30'),
      );

    const { container } = renderCard(makeQuestion(), { onAnswer });

    await user.click(screen.getByRole('radio', { name: /Tres chips/i }));
    const textarea = screen.getByLabelText(/Comentarios o matices adicionales/i);
    await user.type(textarea, 'Mantener borrador intacto');
    await user.click(screen.getByRole('button', { name: 'Enviar Respuesta' }));

    await waitFor(() => {
      const errorBanner = container.querySelector('[data-container="question-card-error"]');
      expect(errorBanner).not.toBeNull();
      expect(errorBanner).toHaveTextContent(/archivado/i);
      expect(errorBanner).not.toHaveTextContent('192.168.31.30');
    });

    expect(screen.getByRole('radio', { name: /Tres chips/i })).toBeChecked();
    expect(textarea).toHaveValue('Mantener borrador intacto');
  });

  it('renders APPLIED trace with resolved labels, ActorSummary, applied_note, and monospace applied_files without form', () => {
    const { container } = renderCard(
      makeQuestion({
        status: 'APPLIED',
        selected_options: ['opt_a'],
        answer_text: 'Usar contrato actual',
        answered_by: {
          id: 'u-1',
          username: 'atorres',
          full_name: 'Andrea Torres',
          name: 'Andrea Torres',
          primary_role: 'ARCHITECT',
          role: 'ARCHITECT',
        },
        answered_at: '2026-12-24T04:30:00Z',
        applied_at: '2026-12-24T05:00:00Z',
        applied_note: 'Aplicada en spec y diseño',
        applied_files: [
          'openspec/changes/demo/design.md',
          'openspec/changes/demo/specs/ui/spec.md',
        ],
      }),
    );

    expect(container.querySelector('[data-container="question-answer-form"]')).toBeNull();
    expect(screen.getByText('Cinco chips')).toBeInTheDocument();
    expect(screen.getByText(/Usar contrato actual/)).toBeInTheDocument();
    expect(screen.getByText(/Andrea Torres \(ARCHITECT\)/)).toBeInTheDocument();

    const trace = container.querySelector('[data-container="question-applied-trace"]');
    expect(trace).not.toBeNull();
    expect(trace).toHaveTextContent('Aplicada en spec y diseño');
    expect(trace).toHaveTextContent('openspec/changes/demo/design.md');
    expect(trace).toHaveTextContent('openspec/changes/demo/specs/ui/spec.md');
    expect(trace?.querySelectorAll('a').length).toBe(0);
  });

  it('renders DISMISSED read-only state and disables controls when unauthorized or archived', () => {
    const { container: dismissedContainer } = renderCard(makeQuestion({ status: 'DISMISSED' }));
    expect(dismissedContainer.querySelector('[data-container="question-answer-form"]')).toBeNull();
    expect(screen.getByText(/Pregunta descartada/i)).toBeInTheDocument();

    renderCard(makeQuestion({ id: 'q-readonly' }), { canAnswer: false, isArchived: true });
    expect(screen.getByText(/Proyecto archivado en modo solo lectura/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar Respuesta' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Descartar' })).toBeDisabled();
  });

  it('renders question-answer-source-badge for HUMAN_WEB, AUTO_RECOMMENDED, SERVICE_TOKEN (with actor=null), DISMISSED non-null, and omits for OPEN or pre-022 null', () => {
    const human = renderCard(
      makeQuestion({
        id: 'q-human',
        status: 'ANSWERED',
        answer_source: 'HUMAN_WEB',
        answered_by: {
          id: 'u-1',
          username: 'atorres',
          full_name: 'Andrea Torres',
          name: 'Andrea Torres',
          primary_role: 'ARCHITECT',
          role: 'ARCHITECT',
        },
        answer_text: 'Ok',
      }),
    );
    const humanBadge = human.container.querySelector(
      '[data-container="question-answer-source-badge"]',
    );
    expect(humanBadge).toHaveTextContent('Origen: Web (HUMAN_WEB)');
    expect(humanBadge?.className).toContain('bg-emerald-50');
    human.unmount();

    const auto = renderCard(
      makeQuestion({
        id: 'q-auto',
        status: 'APPLIED',
        answer_source: 'AUTO_RECOMMENDED',
        answered_by: null,
        selected_options: ['opt_a'],
      }),
    );
    const autoBadge = auto.container.querySelector(
      '[data-container="question-answer-source-badge"]',
    );
    expect(autoBadge).toHaveTextContent('Origen: Recomendación auto (AUTO_RECOMMENDED)');
    expect(autoBadge?.className).toContain('bg-amber-50');
    auto.unmount();

    const svc = renderCard(
      makeQuestion({
        id: 'q-svc',
        status: 'ANSWERED',
        answer_source: 'SERVICE_TOKEN',
        answered_by: null,
        selected_options: ['opt_b'],
      }),
    );
    const svcBadge = svc.container.querySelector(
      '[data-container="question-answer-source-badge"]',
    );
    expect(svcBadge).toHaveTextContent('Origen: Servicio (SERVICE_TOKEN)');
    expect(svcBadge?.className).toContain('bg-slate-100');
    svc.unmount();

    const dismissedWithSource = renderCard(
      makeQuestion({
        id: 'q-dis',
        status: 'DISMISSED',
        answer_source: 'SERVICE_TOKEN',
        answered_by: null,
      }),
    );
    expect(
      dismissedWithSource.container.querySelector(
        '[data-container="question-answer-source-badge"]',
      ),
    ).toHaveTextContent('Origen: Servicio (SERVICE_TOKEN)');
    dismissedWithSource.unmount();

    const openQ = renderCard(
      makeQuestion({
        id: 'q-open',
        status: 'OPEN',
        answer_source: null,
      }),
    );
    expect(
      openQ.container.querySelector('[data-container="question-answer-source-badge"]'),
    ).toBeNull();
    openQ.unmount();

    const legacyApplied = renderCard(
      makeQuestion({
        id: 'q-legacy',
        status: 'APPLIED',
        answer_source: null,
        answered_by: null,
        selected_options: ['opt_a'],
      }),
    );
    expect(
      legacyApplied.container.querySelector('[data-container="question-answer-source-badge"]'),
    ).toBeNull();
  });
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../services/apiClient';
import { ConstitutionAmendmentResponse } from '../../../types';
import { ProposeAmendmentDialog } from '../ProposeAmendmentDialog';

function makeResult(
  overrides?: Partial<ConstitutionAmendmentResponse>,
): ConstitutionAmendmentResponse {
  return {
    change_id: 'ch-9',
    change_key: 'NPF-29.2',
    change_slug: 'amend-stitch-rule',
    change_ref: 'NPF-29.2',
    story_id: 'st-29',
    story_key: 'NPF-29',
    repository_id: 'repo-doc',
    repository_name: 'npf-doc-constitution',
    phase: 'PENDING',
    sync_state: 'NOT_CREATED',
    origin: 'NATIVE',
    proposal_draft_markdown: '# Proposal\nAjuste A4',
    openspec_command: 'openspec new change "amend-stitch-rule"',
    created_at: '2026-12-24T05:20:00Z',
    ...overrides,
  };
}

function renderDialog(
  onSubmit: ReturnType<typeof vi.fn>,
  onSuccess = vi.fn(),
  onClose = vi.fn(),
) {
  return render(
    <MemoryRouter>
      <ProposeAmendmentDialog
        open
        onClose={onClose}
        projectKey="NPF"
        repositoryName="npf-doc-constitution"
        sections={[
          '1. Principios de Producto y Dominio',
          '2. Principios de Arquitectura',
        ]}
        onSubmit={onSubmit}
        onSuccess={onSuccess}
      />
    </MemoryRouter>,
  );
}

function fillRequiredFields() {
  fireEvent.change(screen.getByLabelText(/Título de la enmienda/i), {
    target: { value: 'Aclarar trazabilidad Stitch' },
  });
  fireEvent.change(screen.getByLabelText(/Justificación/i), {
    target: { value: 'Necesitamos documentar divergencias cuando DESIGN_V2 bloquea HTML.' },
  });
  fireEvent.change(screen.getByLabelText(/Cambio propuesto/i), {
    target: { value: 'Permitir declaración explícita en design.md y 05-frontend-web.md.' },
  });
}

describe('ProposeAmendmentDialog', () => {
  it('validates required lengths, change_slug, and target_principles before submitting', async () => {
    const onSubmit = vi.fn();
    renderDialog(onSubmit);

    // Title too short
    fireEvent.change(screen.getByLabelText(/Título de la enmienda/i), { target: { value: 'ab' } });
    fireEvent.click(screen.getByRole('button', { name: /Crear borrador de enmienda/i }));
    expect(
      document.querySelector('[data-container="propose-amendment-error"]'),
    ).toHaveTextContent(/entre 3 y 150 caracteres/i);
    expect(onSubmit).not.toHaveBeenCalled();

    // Rationale too short
    fireEvent.change(screen.getByLabelText(/Título de la enmienda/i), {
      target: { value: 'Título válido' },
    });
    fireEvent.change(screen.getByLabelText(/Justificación/i), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: /Crear borrador de enmienda/i }));
    expect(
      document.querySelector('[data-container="propose-amendment-error"]'),
    ).toHaveTextContent(/justificación debe tener entre 5 y 4000/i);

    // Proposed change too short
    fireEvent.change(screen.getByLabelText(/Justificación/i), {
      target: { value: 'Justificación suficientemente larga' },
    });
    fireEvent.change(screen.getByLabelText(/Cambio propuesto/i), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: /Crear borrador de enmienda/i }));
    expect(
      document.querySelector('[data-container="propose-amendment-error"]'),
    ).toHaveTextContent(/cambio propuesto debe tener entre 5 y 8000/i);

    // Invalid slug
    fillRequiredFields();
    fireEvent.change(screen.getByLabelText(/Slug del Change/i), {
      target: { value: 'Slug_Invalido!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Crear borrador de enmienda/i }));
    expect(
      document.querySelector('[data-container="propose-amendment-error"]'),
    ).toHaveTextContent(/kebab-case/i);

    // Invalid principle code
    fireEvent.change(screen.getByLabelText(/Slug del Change/i), {
      target: { value: 'amend-stitch-rule' },
    });
    fireEvent.change(screen.getByLabelText(/Principios afectados/i), {
      target: { value: 'D1, 99bad' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Crear borrador de enmienda/i }));
    expect(
      document.querySelector('[data-container="propose-amendment-error"]'),
    ).toHaveTextContent(/Códigos de principio inválidos: 99bad/i);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits clean payload with normalized target_principles, notifies success and closes', async () => {
    const result = makeResult();
    const onSubmit = vi.fn().mockResolvedValue(result);
    const onSuccess = vi.fn();
    const onClose = vi.fn();
    renderDialog(onSubmit, onSuccess, onClose);

    fillRequiredFields();
    fireEvent.change(screen.getByLabelText(/Slug del Change/i), {
      target: { value: 'amend-stitch-rule' },
    });
    fireEvent.change(screen.getByLabelText(/Sección objetivo/i), {
      target: { value: '2. Principios de Arquitectura' },
    });
    fireEvent.change(screen.getByLabelText(/Principios afectados/i), {
      target: { value: '[a4], d3 a4' },
    });
    fireEvent.change(screen.getByLabelText(/Historia vinculada/i), {
      target: { value: 'NPF-29' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Crear borrador de enmienda/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        title: 'Aclarar trazabilidad Stitch',
        rationale: 'Necesitamos documentar divergencias cuando DESIGN_V2 bloquea HTML.',
        proposed_change: 'Permitir declaración explícita en design.md y 05-frontend-web.md.',
        change_slug: 'amend-stitch-rule',
        target_section: '2. Principios de Arquitectura',
        target_principles: ['A4', 'D3'],
        story_ref: 'NPF-29',
      });
    });
    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledWith(result);
      expect(onClose).toHaveBeenCalled();
    });
  });

  it.each([
    [
      '403 FORBIDDEN',
      new ApiError(403, 'FORBIDDEN', 'secret token stack trace'),
      /permisos para proponer enmiendas/i,
      false,
    ],
    [
      '404 STORY_NOT_FOUND',
      new ApiError(404, 'STORY_NOT_FOUND', 'missing story'),
      /historia de referencia indicada no existe/i,
      false,
    ],
    [
      '409 PROJECT_ARCHIVED_READ_ONLY',
      new ApiError(409, 'PROJECT_ARCHIVED_READ_ONLY', 'archived'),
      /archivado en modo solo lectura/i,
      false,
    ],
    [
      '409 CONSTITUTION_REPOSITORY_NOT_CONFIGURED',
      new ApiError(409, 'CONSTITUTION_REPOSITORY_NOT_CONFIGURED', 'no repo'),
      /no tiene un repositorio de Constitución configurado/i,
      true,
    ],
    [
      '409 CHANGE_ALREADY_EXISTS',
      new ApiError(409, 'CHANGE_ALREADY_EXISTS', 'duplicate slug'),
      /Ya existe un Change con ese slug/i,
      false,
    ],
    [
      '422 VALIDATION_ERROR',
      new ApiError(422, 'VALIDATION_ERROR', 'raw pydantic dump'),
      /Revisa los campos de la propuesta de enmienda/i,
      false,
    ],
    [
      'network error',
      new TypeError('Failed to fetch http://internal-secret'),
      /No se pudo conectar con el servidor/i,
      false,
    ],
  ])(
    'shows sanitized error for %s and keeps dialog open',
    async (_label, error, expectedPattern, expectsRepoLink) => {
      const onSubmit = vi.fn().mockRejectedValue(error);
      const onClose = vi.fn();
      renderDialog(onSubmit, vi.fn(), onClose);

      fillRequiredFields();
      fireEvent.click(screen.getByRole('button', { name: /Crear borrador de enmienda/i }));

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveAttribute('data-container', 'propose-amendment-error');
      expect(alert).toHaveTextContent(expectedPattern);
      expect(alert).not.toHaveTextContent(/stack trace|pydantic dump|internal-secret/i);
      expect(onClose).not.toHaveBeenCalled();

      if (expectsRepoLink) {
        expect(screen.getByRole('link', { name: /Ir al Mapa de Repositorios/i })).toHaveAttribute(
          'href',
          '/projects/NPF/repositories',
        );
      }
    },
  );
});

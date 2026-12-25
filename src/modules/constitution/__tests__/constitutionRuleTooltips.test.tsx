import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ProjectConstitutionResponse } from '../../../types';
import {
  buildConstitutionRuleIndex,
  formatRuleDescriptionPreview,
  normalizeRuleCode,
} from '../constitutionRuleIndex';
import { ConstitutionRuleChip, ConstitutionRuleTooltip } from '../ConstitutionRuleTooltip';

export const SAMPLE_CONSTITUTION: ProjectConstitutionResponse = {
  project_key: 'NPF',
  has_constitution: true,
  repository_name: 'npf-doc-constitution',
  rel_path: 'CONSTITUTION.md',
  sections: [
    '1. Principios de Producto y Dominio',
    '2. Principios de Arquitectura',
    '3. Principios de Seguridad y Operación',
    '5. Prohibiciones Explícitas',
  ],
  principles: [
    {
      id: 'D1',
      category: 'D',
      title: 'Claridad de lenguaje ubicuo',
      description: 'Usa el [Glosario](../docs/09-glosario.md) y `Story` oficiales.',
      section: '1. Principios de Producto y Dominio',
      status: 'ACTIVE',
      raw_markdown: '',
    },
    {
      id: 'A4',
      category: 'A',
      title: 'Interfaces visuales diseñadas en Google Stitch',
      description: 'Todo repositorio UI mantiene su **proyecto Stitch** canónico.',
      section: '2. Principios de Arquitectura',
      status: 'ACTIVE',
      raw_markdown: '',
    },
    {
      id: 'S5',
      category: 'S',
      title: 'Modelo relacional en 3FN',
      description: 'Sin dependencias transitivas ni atributos multivaluados.',
      section: '3. Principios de Seguridad y Operación',
      status: 'ACTIVE',
      raw_markdown: '',
    },
  ],
  prohibitions: [
    {
      id: 'P1',
      index: 1,
      text: 'No commitear secretos ni devolverlos en texto plano `[S1]`.',
      references: ['S1'],
      raw_markdown: '',
    },
  ],
};

describe('constitutionRuleIndex', () => {
  it('normalizes rule codes with or without brackets and whitespace', () => {
    expect(normalizeRuleCode('[A4]')).toBe('A4');
    expect(normalizeRuleCode(' a4 ')).toBe('A4');
    expect(normalizeRuleCode('[[s5]]')).toBe('S5');
  });

  it('formats inline markdown syntax into clean plain text previews', () => {
    expect(
      formatRuleDescriptionPreview('Usa el [Glosario](../docs/09-glosario.md), **regla** y `Story`.'),
    ).toBe('Usa el Glosario, regla y Story.');
  });

  it('indexes principles and prohibitions and returns empty map without constitution', () => {
    expect(buildConstitutionRuleIndex(null).size).toBe(0);
    expect(
      buildConstitutionRuleIndex({ project_key: 'NPF', has_constitution: false, sections: [] }).size,
    ).toBe(0);

    const index = buildConstitutionRuleIndex(SAMPLE_CONSTITUTION);
    expect(index.get('A4')).toMatchObject({
      code: 'A4',
      displayCode: '[A4]',
      categoryKey: 'A',
      categoryLabel: 'Arquitectura [A]',
      title: 'Interfaces visuales diseñadas en Google Stitch',
    });
    expect(index.get('P1')).toMatchObject({
      code: 'P1',
      displayCode: '[P1]',
      categoryKey: 'PROHIBITIONS',
      categoryLabel: 'Prohibiciones',
      title: 'Prohibición #1',
    });
  });
});

describe('ConstitutionRuleTooltip', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens on hover/focus via document.body portal, navigates to constitution, closes on Escape, and stops parent clicks', async () => {
    const user = userEvent.setup();
    const index = buildConstitutionRuleIndex(SAMPLE_CONSTITUTION);
    const parentClick = vi.fn();
    const parentKeyDown = vi.fn();

    render(
      <MemoryRouter>
        <div
          role="button"
          tabIndex={0}
          aria-label="Tarjeta padre"
          className="overflow-hidden"
          onClick={parentClick}
          onKeyDown={parentKeyDown}
        >
          <ConstitutionRuleChip code="A4" projectKey="NPF" rulesByCode={index} />
        </div>
      </MemoryRouter>,
    );

    expect(document.querySelector('[data-container="constitution-rule-tooltip"]')).toBeNull();

    const trigger = screen.getByRole('button', { name: 'A4' });
    await user.hover(trigger);

    const tooltip = screen.getByRole('tooltip');
    expect(tooltip).toHaveAttribute('data-container', 'constitution-rule-tooltip');
    expect(tooltip.parentElement).toBe(document.body);
    expect(within(tooltip).getByText('[A4]')).toBeInTheDocument();
    expect(within(tooltip).getByText('Arquitectura [A]')).toBeInTheDocument();
    expect(
      within(tooltip).getByText('Interfaces visuales diseñadas en Google Stitch'),
    ).toBeInTheDocument();
    expect(within(tooltip).getByText(/proyecto Stitch/)).toBeInTheDocument();

    const link = within(tooltip).getByRole('link', { name: /Ver en Constitución/i });
    expect(link).toHaveAttribute('href', '/projects/NPF/constitution');

    // Escape closes immediately
    await user.keyboard('{Escape}');
    expect(document.querySelector('[data-container="constitution-rule-tooltip"]')).toBeNull();

    // Focus opens again; Enter/Space stop propagation
    fireEvent.focus(trigger);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.keyDown(trigger, { key: 'Enter' });
    fireEvent.click(trigger);
    expect(parentClick).not.toHaveBeenCalled();
    expect(parentKeyDown).not.toHaveBeenCalled();
  });

  it('closes after short delay on mouseleave and stays open when moving into tooltip', () => {
    vi.useFakeTimers();
    const index = buildConstitutionRuleIndex(SAMPLE_CONSTITUTION);

    render(
      <MemoryRouter>
        <ConstitutionRuleTooltip code="[S5]" projectKey="NPF" rulesByCode={index} />
      </MemoryRouter>,
    );

    const trigger = screen.getByRole('button', { name: '[S5]' });
    fireEvent.mouseEnter(trigger);
    const tooltip = screen.getByRole('tooltip');

    fireEvent.mouseLeave(trigger);
    fireEvent.mouseEnter(tooltip);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByRole('tooltip')).toBeInTheDocument();

    fireEvent.mouseLeave(tooltip);
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('degrades cleanly for unknown rule codes or missing constitution', () => {
    const index = buildConstitutionRuleIndex(SAMPLE_CONSTITUTION);

    render(
      <MemoryRouter>
        <div>
          <ConstitutionRuleChip code="X99" projectKey="NPF" rulesByCode={index} />
          <span>
            <ConstitutionRuleTooltip code="[A4]" projectKey={undefined} rulesByCode={index} />
          </span>
          <span>
            <ConstitutionRuleTooltip code="[Z99]" projectKey="NPF" rulesByCode={index} />
          </span>
        </div>
      </MemoryRouter>,
    );

    const unknownChip = screen.getByText('X99');
    expect(unknownChip.tagName).toBe('SPAN');
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('[A4]')).toBeInTheDocument();
    expect(screen.getByText('[Z99]')).toBeInTheDocument();
  });

  it('dismisses open portal tooltip on scroll and resize', () => {
    const index = buildConstitutionRuleIndex(SAMPLE_CONSTITUTION);

    render(
      <MemoryRouter>
        <ConstitutionRuleTooltip code="[A4]" projectKey="NPF" rulesByCode={index} />
      </MemoryRouter>,
    );

    const trigger = screen.getByRole('button', { name: '[A4]' });
    fireEvent.mouseEnter(trigger);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();

    fireEvent.scroll(window);
    expect(screen.queryByRole('tooltip')).toBeNull();

    fireEvent.focus(trigger);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();

    fireEvent.resize(window);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});

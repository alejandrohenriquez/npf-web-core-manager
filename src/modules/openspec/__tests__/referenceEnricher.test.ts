import { describe, expect, it } from 'vitest';
import { buildConstitutionRuleIndex } from '../../constitution/constitutionRuleIndex';
import { remarkEnrichNpfReferences, tokenizeNpfReferences } from '../referenceEnricher';

const SAMPLE_CONSTITUTION = {
  project_key: 'NPF',
  has_constitution: true,
  sections: [],
  principles: [
    {
      id: 'D1',
      category: 'D' as const,
      title: 'Claridad de lenguaje ubicuo',
      description: 'Vocabulario oficial.',
      section: '1. Dominio',
      status: 'ACTIVE',
      raw_markdown: '',
    },
    {
      id: 'A4',
      category: 'A' as const,
      title: 'Stitch',
      description: 'Proyecto Stitch canónico.',
      section: '2. Arquitectura',
      status: 'ACTIVE',
      raw_markdown: '',
    },
    {
      id: 'S5',
      category: 'S' as const,
      title: 'Modelo 3FN',
      description: 'Sin transitivas.',
      section: '3. Seguridad',
      status: 'ACTIVE',
      raw_markdown: '',
    },
  ],
  prohibitions: [],
};

describe('referenceEnricher', () => {
  const rulesByCode = buildConstitutionRuleIndex(SAMPLE_CONSTITUTION);

  it('tokenizes indexed rules and matches KEY-N.M before KEY-N while respecting boundaries', () => {
    expect(
      tokenizeNpfReferences('Ver [A4], [x], [0], [Z99], NPF-44.1, NPF-44.1., (NPF-44), NPF-44,', {
        projectKey: 'NPF',
        rulesByCode,
      }),
    ).toEqual([
      { kind: 'text', value: 'Ver ' },
      { kind: 'rule', value: '[A4]', code: 'A4' },
      { kind: 'text', value: ', [x], [0], [Z99], ' },
      { kind: 'change', value: 'NPF-44.1', key: 'NPF-44.1', href: '/projects/NPF/changes/NPF-44.1' },
      { kind: 'text', value: ', ' },
      { kind: 'change', value: 'NPF-44.1', key: 'NPF-44.1', href: '/projects/NPF/changes/NPF-44.1' },
      { kind: 'text', value: '., (' },
      { kind: 'story', value: 'NPF-44', key: 'NPF-44', href: '/projects/NPF/stories/NPF-44' },
      { kind: 'text', value: '), ' },
      { kind: 'story', value: 'NPF-44', key: 'NPF-44', href: '/projects/NPF/stories/NPF-44' },
      { kind: 'text', value: ',' },
    ]);
  });

  it('excludes epics, other projects, sub-numberings, adjacent words, lowercase, and paths', () => {
    const excluded = 'NPF-E8 P12NT-14 NPF-44.1.2 XNPF-44 npf-44 NPF-44a NPF-44-foo docs/NPF-44.md NPF-44/design.md';
    expect(tokenizeNpfReferences(excluded, { projectKey: 'NPF', rulesByCode })).toEqual([
      { kind: 'text', value: excluded },
    ]);
  });

  it('remarkEnrichNpfReferences excludes code, inlineCode, link, linkReference, image, definition, and html', () => {
    const tree = {
      type: 'root',
      children: [
        { type: 'paragraph', children: [{ type: 'text', value: 'Regla [A4] en NPF-44.1' }] },
        { type: 'inlineCode', value: '[A4] NPF-44.1' },
        { type: 'code', value: '[S5] NPF-44' },
        { type: 'link', children: [{ type: 'text', value: '[A4] NPF-44' }] },
        { type: 'linkReference', children: [{ type: 'text', value: '[A4] NPF-44' }] },
        { type: 'image', children: [{ type: 'text', value: '[A4]' }] },
        { type: 'imageReference', children: [{ type: 'text', value: '[A4]' }] },
        { type: 'definition', value: 'NPF-44' },
        { type: 'html', value: '<p>[A4] NPF-44</p>' },
      ],
    };

    const plugin = remarkEnrichNpfReferences({ projectKey: 'NPF', rulesByCode });
    plugin(tree);

    expect(tree.children[0].children).toHaveLength(4);
    expect(tree.children[0].children?.[1]).toMatchObject({
      type: 'npfRuleRef',
      data: { hName: 'npf-rule-ref', hProperties: { 'data-code': 'A4', 'data-label': '[A4]' } },
    });
    expect(tree.children[0].children?.[3]).toMatchObject({
      type: 'npfEntityLink',
      data: {
        hName: 'npf-entity-link',
        hProperties: {
          'data-kind': 'change',
          'data-key': 'NPF-44.1',
          href: '/projects/NPF/changes/NPF-44.1',
        },
      },
    });

    // Excluded nodes remain unchanged
    expect(tree.children[1]).toEqual({ type: 'inlineCode', value: '[A4] NPF-44.1' });
    expect(tree.children[2]).toEqual({ type: 'code', value: '[S5] NPF-44' });
    expect(tree.children[3]).toEqual({
      type: 'link',
      children: [{ type: 'text', value: '[A4] NPF-44' }],
    });
    expect(tree.children[4]).toEqual({
      type: 'linkReference',
      children: [{ type: 'text', value: '[A4] NPF-44' }],
    });
    expect(tree.children[5]).toEqual({
      type: 'image',
      children: [{ type: 'text', value: '[A4]' }],
    });
    expect(tree.children[6]).toEqual({
      type: 'imageReference',
      children: [{ type: 'text', value: '[A4]' }],
    });
    expect(tree.children[7]).toEqual({ type: 'definition', value: 'NPF-44' });
    expect(tree.children[8]).toEqual({ type: 'html', value: '<p>[A4] NPF-44</p>' });
  });
});

import {
  ConstitutionPrincipleCategory,
  ProjectConstitutionResponse,
} from '../../types';
import { CONSTITUTION_CATEGORY_META } from './constitutionFormatters';

export interface ConstitutionRuleEntry {
  code: string;
  displayCode: string;
  categoryKey: ConstitutionPrincipleCategory | 'PROHIBITIONS';
  categoryLabel: string;
  badgeClass: string;
  title: string;
  description: string;
  section?: string;
}

export const EMPTY_CONSTITUTION_RULE_MAP: ReadonlyMap<string, ConstitutionRuleEntry> = new Map();

export function normalizeRuleCode(raw: string): string {
  return raw.trim().replace(/^\[+|\]+$/g, '').trim().toUpperCase();
}

export function formatRuleDescriptionPreview(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/__([^_\n]+)__/g, '$1')
    .replace(/(^|[\s(])\*([^*\n]+?)\*(?=$|[\s.,;:!?)])/gm, '$1$2')
    .trim();
}

export function buildConstitutionRuleIndex(
  data?: ProjectConstitutionResponse | null,
): ReadonlyMap<string, ConstitutionRuleEntry> {
  if (!data?.has_constitution) {
    return EMPTY_CONSTITUTION_RULE_MAP;
  }

  const index = new Map<string, ConstitutionRuleEntry>();

  for (const principle of data.principles ?? []) {
    const code = normalizeRuleCode(principle.id);
    if (!code) continue;
    const meta = CONSTITUTION_CATEGORY_META[principle.category] ?? CONSTITUTION_CATEGORY_META.ALL;
    index.set(code, {
      code,
      displayCode: `[${code}]`,
      categoryKey: principle.category,
      categoryLabel: meta.label,
      badgeClass: meta.badgeClass,
      title: principle.title,
      description: principle.description,
      section: principle.section || undefined,
    });
  }

  const prohibitionsMeta = CONSTITUTION_CATEGORY_META.PROHIBITIONS;
  for (const prohibition of data.prohibitions ?? []) {
    const code = normalizeRuleCode(prohibition.id);
    if (!code) continue;
    index.set(code, {
      code,
      displayCode: `[${code}]`,
      categoryKey: 'PROHIBITIONS',
      categoryLabel: prohibitionsMeta.label,
      badgeClass: prohibitionsMeta.badgeClass,
      title: `Prohibición #${prohibition.index}`,
      description: prohibition.text,
      section: '5. Prohibiciones Explícitas',
    });
  }

  return index.size > 0 ? index : EMPTY_CONSTITUTION_RULE_MAP;
}

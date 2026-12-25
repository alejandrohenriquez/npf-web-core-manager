import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  Code,
  Copy,
  Eye,
  ExternalLink,
  Gavel,
  GitBranch,
  Languages,
  Lock,
  Scale,
  Search,
  ShieldAlert,
  Terminal,
  X,
} from 'lucide-react';
import {
  useCreateConstitutionAmendmentMutation,
  useProjectConstitutionQuery,
} from '../../hooks/useProjectConstitutionQuery';
import { useUserProfileQuery } from '../../hooks/useUserProfileQuery';
import { projectsService } from '../../services/projectsService';
import {
  ConstitutionAmendmentResponse,
  ConstitutionCategoryFilter,
  ConstitutionPrincipleCategory,
  ConstitutionPrincipleResponse,
} from '../../types';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { SafeMarkdownContent } from '../openspec/SafeMarkdownContent';
import { ConstitutionReferenceProvider } from './ConstitutionReferenceProvider';
import { ConstitutionRuleChip } from './ConstitutionRuleTooltip';
import { ProposeAmendmentDialog } from './ProposeAmendmentDialog';
import {
  CONSTITUTION_CATEGORY_META,
  CONSTITUTION_CATEGORY_ORDER,
  canReviewArtifactsForProject,
  extractGovernanceSectionMarkdown,
  formatConstitutionShortSha,
  formatSyncedTimestamp,
  getConstitutionChangeInspectPath,
  getConstitutionStatusMeta,
  getPrincipleCategoryMeta,
  mapConstitutionLoadError,
  slugifySectionAnchor,
} from './constitutionFormatters';

interface ConstitutionViewProps {
  projectKey: string;
}

type ViewMode = 'structured' | 'raw';

const REF_CATEGORY_STYLE: Record<string, string> = {
  D: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  A: 'bg-sky-50 text-sky-700 border-sky-200',
  S: 'bg-amber-50 text-amber-800 border-amber-200',
  Q: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

function getReferenceChipClass(reference: string): string {
  const clean = reference.replace(/^\[+|\]+$/g, '').trim().toUpperCase();
  return REF_CATEGORY_STYLE[clean[0]] ?? 'bg-slate-100 text-slate-700 border-slate-200';
}

function formatReferenceLabel(reference: string): string {
  const clean = reference.replace(/^\[+|\]+$/g, '').trim();
  return clean ? `[${clean}]` : reference;
}

function getSectionNavHint(
  section: string,
  principles: ConstitutionPrincipleResponse[],
  prohibitionsCount: number,
): string | null {
  const matched = principles.filter((p) => p.section === section);
  if (matched.length > 0) {
    if (matched.length === 1) return matched[0].id;
    return `${matched[0].id}–${matched[matched.length - 1].id}`;
  }
  if (/prohibici/i.test(section)) {
    return String(prohibitionsCount);
  }
  if (/gobernanza/i.test(section)) {
    return 'ADR';
  }
  return null;
}

async function safeCopyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export const ConstitutionView: React.FC<ConstitutionViewProps> = ({ projectKey }) => {
  const [viewMode, setViewMode] = useState<ViewMode>('structured');
  const [activeCategory, setActiveCategory] = useState<ConstitutionCategoryFilter>('ALL');
  const [searchDraft, setSearchDraft] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [lastAmendment, setLastAmendment] = useState<ConstitutionAmendmentResponse | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebouncedQ(searchDraft.trim());
    }, 250);
    return () => window.clearTimeout(handle);
  }, [searchDraft]);

  const encodedProjectKey = encodeURIComponent(projectKey);

  const profileQuery = useUserProfileQuery();
  const projectQuery = useQuery({
    queryKey: ['project', projectKey],
    queryFn: () => projectsService.getProject(projectKey),
    enabled: Boolean(projectKey),
  });
  const constitutionQuery = useProjectConstitutionQuery(projectKey, {
    category: activeCategory,
    q: debouncedQ || undefined,
  });
  const amendmentMutation = useCreateConstitutionAmendmentMutation(projectKey);

  const data = constitutionQuery.data;
  const project = projectQuery.data;

  // Fail-closed RBAC policy (design.md §3.5)
  const canProposeRole =
    !profileQuery.isLoading &&
    !profileQuery.isError &&
    canReviewArtifactsForProject(profileQuery.data, profileQuery.isError, projectKey);
  const isArchived = project?.status === 'ARCHIVED';
  const hasConstitutionRepo = Boolean(
    data?.repository_id || project?.constitution_repository_id,
  );
  const canSubmitAmendment =
    canProposeRole &&
    !projectQuery.isLoading &&
    !projectQuery.isError &&
    !isArchived &&
    hasConstitutionRepo;

  const readOnlyBannerMessage = useMemo(() => {
    if (profileQuery.isLoading) {
      return 'Verificando permisos del usuario...';
    }
    if (profileQuery.isError) {
      return 'No se pudieron verificar tus permisos (modo solo lectura por seguridad).';
    }
    if (!canProposeRole) {
      return 'Modo solo lectura: se requiere rol ARCHITECT, OWNER o administrador del sistema para proponer enmiendas.';
    }
    if (projectQuery.isLoading) {
      return 'Verificando estado de escritura del proyecto...';
    }
    if (projectQuery.isError) {
      return 'No se pudo verificar si el proyecto está archivado (solo lectura por seguridad).';
    }
    if (isArchived) {
      return 'Proyecto archivado en modo solo lectura: no se admiten propuestas de enmienda.';
    }
    return null;
  }, [
    canProposeRole,
    isArchived,
    profileQuery.isError,
    profileQuery.isLoading,
    projectQuery.isError,
    projectQuery.isLoading,
  ]);

  const showMissingRepoNotice =
    canProposeRole &&
    !projectQuery.isLoading &&
    !projectQuery.isError &&
    !isArchived &&
    !hasConstitutionRepo;

  const hasActiveFilters = activeCategory !== 'ALL' || debouncedQ.length > 0;
  const hasDraftFilters = activeCategory !== 'ALL' || searchDraft.trim().length > 0;

  const handleCopy = async (key: string, text: string) => {
    const ok = await safeCopyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2000);
    }
  };

  const handleClearFilters = () => {
    setActiveCategory('ALL');
    setSearchDraft('');
    setDebouncedQ('');
  };

  const handleOpenProposalDialog = () => {
    if (!canSubmitAmendment) return;
    setDialogOpen(true);
  };

  const handleSectionLinkClick = () => {
    if (viewMode !== 'structured') {
      setViewMode('structured');
    }
  };

  const metadata = data?.metadata ?? null;
  const principles = data?.principles ?? [];
  const prohibitions = data?.prohibitions ?? [];
  const sections = data?.sections ?? [];
  const countsByCategory = data?.counts_by_category ?? {
    D: 0,
    A: 0,
    S: 0,
    Q: 0,
    PROHIBITIONS: 0,
  };
  const activePrinciplesCount =
    typeof data?.active_principles_count === 'number'
      ? data.active_principles_count
      : countsByCategory.D + countsByCategory.A + countsByCategory.S + countsByCategory.Q;
  const prohibitionsCount =
    typeof data?.prohibitions_count === 'number'
      ? data.prohibitions_count
      : countsByCategory.PROHIBITIONS;

  const shortSha = formatConstitutionShortSha(data?.source_sha256);
  const syncedLabel = formatSyncedTimestamp(data?.synced_at);
  const statusMeta = getConstitutionStatusMeta(metadata?.status);

  const groupedPrinciples = useMemo(() => {
    const map = new Map<string, ConstitutionPrincipleResponse[]>();
    for (const item of principles) {
      const groupKey = item.section || 'Principios';
      const existing = map.get(groupKey);
      if (existing) {
        existing.push(item);
      } else {
        map.set(groupKey, [item]);
      }
    }
    return Array.from(map.entries());
  }, [principles]);

  const prohibitionsSectionTitle = useMemo(() => {
    return (
      sections.find((sec) => /prohibici/i.test(sec)) || 'Prohibiciones Explícitas'
    );
  }, [sections]);

  const governanceSectionTitle = useMemo(() => {
    return sections.find((sec) => /gobernanza/i.test(sec)) || 'Gobernanza';
  }, [sections]);

  const governanceMarkdown = useMemo(() => {
    if (hasActiveFilters) return null;
    return extractGovernanceSectionMarkdown(data?.content);
  }, [data?.content, hasActiveFilters]);

  const getCategoryCount = (category: ConstitutionCategoryFilter): number => {
    if (category === 'ALL') {
      return activePrinciplesCount + prohibitionsCount;
    }
    return countsByCategory[category] ?? 0;
  };

  return (
    <ConstitutionReferenceProvider projectKey={projectKey}>
      <div data-container="constitution-view" className="space-y-5">
      {/* Header */}
      <div
        data-container="constitution-header"
        className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 bg-white border border-slate-200 rounded-xl px-5 py-4 shadow-sm"
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <Link
            to={`/projects/${encodedProjectKey}`}
            className="p-2 rounded-lg hover:bg-slate-100 transition text-slate-500 shrink-0"
            aria-label="Volver al Cockpit"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100">
                {projectKey}
              </span>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                Constitución del Proyecto
              </h1>
              {metadata?.version && (
                <Badge variant="outline" className="font-mono text-[11px]">
                  v{metadata.version}
                </Badge>
              )}
              {data?.has_constitution && (
                <Badge variant="outline" className={`text-[11px] ${statusMeta.badgeClass}`}>
                  {statusMeta.label}
                </Badge>
              )}
              {isArchived && (
                <Badge variant="warning" className="text-[10px]">
                  ARCHIVED · Solo lectura
                </Badge>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{project?.name ? `${project.name} · ` : ''}Invariantes transversales</span>
              {data?.repository_name && (
                <span className="font-mono text-slate-700">
                  {data.repository_name}/{data.rel_path || 'CONSTITUTION.md'}
                </span>
              )}
              {data?.source_sha256 && (
                <span className="font-mono text-slate-600">SHA-256: {shortSha}</span>
              )}
              {data?.synced_at && (
                <span className="text-slate-500">Sync: {syncedLabel}</span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {data?.has_constitution && (
            <div
              role="group"
              aria-label="Modo de visualización"
              className="inline-flex items-center rounded-md bg-slate-100 p-0.5 text-xs font-medium"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'structured'}
                onClick={() => setViewMode('structured')}
                className={`px-2.5 py-1.5 rounded inline-flex items-center gap-1.5 transition ${
                  viewMode === 'structured'
                    ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Estructurada</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'raw'}
                onClick={() => setViewMode('raw')}
                className={`px-2.5 py-1.5 rounded inline-flex items-center gap-1.5 transition ${
                  viewMode === 'raw'
                    ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Code className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Markdown</span>
              </button>
            </div>
          )}

          <nav
            aria-label="Navegación del proyecto"
            className="flex flex-wrap items-center rounded-md bg-slate-100 p-0.5 text-xs font-medium"
          >
            <Link
              to={`/projects/${encodedProjectKey}/changes`}
              className="px-3 py-1.5 rounded text-slate-600 hover:text-slate-900 transition whitespace-nowrap"
            >
              Catálogo de Changes
            </Link>
            <Link
              to={`/projects/${encodedProjectKey}/repositories`}
              className="px-3 py-1.5 rounded text-slate-600 hover:text-slate-900 transition whitespace-nowrap"
            >
              Mapa de Repositorios
            </Link>
            <span
              aria-current="page"
              className="px-3 py-1.5 rounded bg-white text-indigo-700 shadow-sm font-semibold whitespace-nowrap"
            >
              Constitución
            </span>
          </nav>
        </div>
      </div>

      {/* Read-only RBAC / Archived Banner */}
      {readOnlyBannerMessage && (
        <div
          data-container="constitution-readonly-banner"
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
          <p>{readOnlyBannerMessage}</p>
        </div>
      )}

      {/* Loading State */}
      {constitutionQuery.isLoading && (
        <div
          data-container="constitution-loading-state"
          className="space-y-5 animate-pulse"
          aria-busy="true"
          aria-label="Cargando Constitución del proyecto"
        >
          <Card className="p-4 border border-slate-200 bg-white grid grid-cols-1 md:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="space-y-2">
                <div className="h-3 w-32 bg-slate-200 rounded" />
                <div className="h-4 w-full bg-slate-100 rounded" />
                <div className="h-4 w-3/4 bg-slate-100 rounded" />
              </div>
            ))}
          </Card>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-4">
              <Card className="p-5 border border-slate-200 bg-white space-y-3">
                <div className="h-5 w-40 bg-slate-200 rounded" />
                <div className="grid grid-cols-2 gap-3">
                  <div className="h-16 bg-slate-100 rounded-lg" />
                  <div className="h-16 bg-slate-100 rounded-lg" />
                </div>
                <div className="h-9 w-full bg-slate-200 rounded-lg" />
              </Card>
            </div>
            <div className="lg:col-span-8 space-y-4">
              <Card className="p-4 border border-slate-200 bg-white h-14" />
              <Card className="p-5 border border-slate-200 bg-white h-40" />
              <Card className="p-5 border border-slate-200 bg-white h-40" />
            </div>
          </div>
        </div>
      )}

      {/* Error State */}
      {!constitutionQuery.isLoading && constitutionQuery.isError && (
        <Card
          data-container="constitution-error-state"
          role="alert"
          className="p-6 border border-red-200 bg-red-50 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3 text-sm text-red-800">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="font-semibold text-red-900">
                Error al cargar la Constitución
              </h2>
              <p className="text-xs text-red-700">
                {mapConstitutionLoadError(constitutionQuery.error)}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void constitutionQuery.refetch()}
          >
            Reintentar
          </Button>
        </Card>
      )}

      {/* Global Empty State */}
      {!constitutionQuery.isLoading &&
        !constitutionQuery.isError &&
        data &&
        !data.has_constitution && (
          <Card
            data-container="constitution-empty-state"
            className="p-10 text-center border border-slate-200 bg-white space-y-4"
          >
            <div className="mx-auto w-12 h-12 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <BookOpen className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-slate-900">
                Sin Constitución indexada para {projectKey}
              </h2>
              <p className="text-sm text-slate-600 max-w-xl mx-auto">
                {data.repository_name ? (
                  <>
                    El repositorio{' '}
                    <span className="font-mono font-semibold text-slate-800">
                      {data.repository_name}
                    </span>{' '}
                    está vinculado como Constitución, pero todavía no contiene un archivo{' '}
                    <span className="font-mono text-slate-800">CONSTITUTION.md</span> sincronizado
                    por <span className="font-mono text-slate-800">npf-watcher</span>.
                  </>
                ) : (
                  <>
                    Aún no se vincula un repositorio de Constitución. Crea el repositorio semilla{' '}
                    <span className="font-mono font-semibold text-slate-800">
                      {projectKey.toLowerCase()}-doc-constitution
                    </span>{' '}
                    con <span className="font-mono text-slate-800">CONSTITUTION.md</span> o designa
                    un repositorio existente desde el Mapa de Repositorios.
                  </>
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <Link to={`/projects/${encodedProjectKey}/repositories`}>
                <Button variant="outline" size="sm" className="gap-1.5">
                  <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ir al Mapa de Repositorios</span>
                </Button>
              </Link>
              {canProposeRole && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleOpenProposalDialog}
                  disabled={!canSubmitAmendment}
                  className="gap-1.5"
                >
                  <Gavel className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Proponer enmienda</span>
                </Button>
              )}
            </div>
          </Card>
        )}

      {/* Loaded Constitution */}
      {!constitutionQuery.isLoading &&
        !constitutionQuery.isError &&
        data &&
        data.has_constitution && (
          <>
            {/* Metadata Strip (3 blocks) */}
            <section
              data-container="constitution-metadata-strip"
              className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4 divide-y md:divide-y-0 md:divide-x divide-slate-200"
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100 flex items-center justify-center shrink-0 mt-0.5">
                  <Scale className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Jerarquía de Precedencia
                  </span>
                  {metadata?.precedence_hierarchy && metadata.precedence_hierarchy.length > 0 ? (
                    <p className="text-xs text-slate-800 leading-relaxed">
                      {metadata.precedence_hierarchy.map((item, idx) => (
                        <React.Fragment key={`${item}-${idx}`}>
                          {idx > 0 && (
                            <span className="mx-1.5 font-semibold text-indigo-600">&gt;</span>
                          )}
                          <span>{item}</span>
                        </React.Fragment>
                      ))}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500">
                      No especificada en el encabezado del documento.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3 pt-3 md:pt-0 md:pl-4">
                <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center shrink-0 mt-0.5">
                  <BookOpen className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Uso en Changes
                  </span>
                  <p className="text-xs text-slate-800 leading-relaxed">
                    Cada Change cita sus principios aplicables (por ejemplo{' '}
                    <span className="font-mono text-indigo-700">[D3]</span>,{' '}
                    <span className="font-mono text-sky-700">[A4]</span>,{' '}
                    <span className="font-mono text-amber-800">[S1]</span>). Toda excepción
                    requiere una Open Question bloqueante respondida o un ADR registrado.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 pt-3 md:pt-0 md:pl-4">
                <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-800 border border-amber-100 flex items-center justify-center shrink-0 mt-0.5">
                  <Languages className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Convención de Idioma
                  </span>
                  <p className="text-xs text-slate-800 leading-relaxed">
                    {metadata?.language_convention ||
                      'No especificada en el encabezado del documento.'}
                  </p>
                </div>
              </div>
            </section>

            {/* 2-Column Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Sidebar */}
              <aside
                data-container="constitution-sidebar"
                className="lg:col-span-4 flex flex-col gap-5 lg:sticky lg:top-20"
              >
                {/* Governance Status Card */}
                <Card
                  data-container="constitution-status-card"
                  className="p-5 border border-slate-200 bg-white shadow-sm flex flex-col gap-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono text-xs font-medium border border-indigo-200 truncate">
                      {data.rel_path || 'CONSTITUTION.md'}
                      {metadata?.version ? ` · v${metadata.version}` : ''}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${statusMeta.textClass}`}
                    >
                      <span className={`w-2 h-2 rounded-full ${statusMeta.dotClass}`} />
                      {statusMeta.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                      <div className="text-xl font-bold text-slate-900 tabular-nums">
                        {activePrinciplesCount}
                      </div>
                      <div className="text-[11px] font-medium text-slate-500">
                        Principios activos
                      </div>
                    </div>
                    <div className="bg-red-50/50 border border-red-200/80 rounded-lg p-3">
                      <div className="text-xl font-bold text-red-700 tabular-nums">
                        {prohibitionsCount}
                      </div>
                      <div className="text-[11px] font-medium text-slate-600">
                        Prohibiciones
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Fecha efectiva</span>
                      <span className="font-mono text-slate-800">
                        {metadata?.effective_date || '—'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Repo fuente</span>
                      <span className="font-mono text-indigo-700 truncate">
                        {data.repository_name || 'Sin vincular'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">SHA-256</span>
                      <div className="inline-flex items-center gap-1.5">
                        <span
                          className="font-mono text-slate-800"
                          title={data.source_sha256 || undefined}
                        >
                          {shortSha}
                        </span>
                        {data.source_sha256 && (
                          <button
                            type="button"
                            onClick={() => void handleCopy('sha', data.source_sha256!)}
                            aria-label="Copiar SHA-256 completo"
                            className="p-1 rounded hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition"
                          >
                            {copiedKey === 'sha' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Última sincronización</span>
                      <span className="font-mono text-slate-700">{syncedLabel}</span>
                    </div>
                  </div>

                  {canProposeRole && (
                    <div className="space-y-2 pt-1">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        className="w-full gap-2 py-2.5"
                        onClick={handleOpenProposalDialog}
                        disabled={!canSubmitAmendment}
                      >
                        <Gavel className="w-4 h-4" aria-hidden="true" />
                        <span>Proponer enmienda</span>
                      </Button>

                      {showMissingRepoNotice && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 space-y-1">
                          <p>
                            Este proyecto aún no tiene un repositorio de Constitución configurado.
                          </p>
                          <Link
                            to={`/projects/${encodedProjectKey}/repositories`}
                            className="font-semibold underline hover:text-amber-950"
                          >
                            Configurar en Mapa de Repositorios
                          </Link>
                        </div>
                      )}
                    </div>
                  )}

                  {lastAmendment && (
                    <div
                      data-container="constitution-amendment-feedback"
                      role="status"
                      className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 space-y-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-emerald-900">
                            Borrador de enmienda creado
                          </div>
                          <div className="font-mono text-[11px] text-emerald-800 mt-0.5 break-all">
                            {lastAmendment.change_ref} · {lastAmendment.repository_name}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline" className="text-[10px] font-mono bg-white">
                              {lastAmendment.phase} / {lastAmendment.sync_state}
                            </Badge>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setLastAmendment(null)}
                          aria-label="Ocultar confirmación de enmienda"
                          className="p-0.5 rounded text-emerald-700 hover:bg-emerald-100"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-900">
                            <Terminal className="w-3 h-3" aria-hidden="true" />
                            Comando OpenSpec ({lastAmendment.repository_name})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy('cmd', lastAmendment.openspec_command)
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 hover:text-emerald-950"
                          >
                            {copiedKey === 'cmd' ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Copiado</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copiar comando</span>
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="rounded bg-slate-900 text-slate-100 px-2.5 py-2 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap">
                          {lastAmendment.openspec_command}
                        </pre>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-emerald-900">
                            Borrador proposal.md
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy('draft', lastAmendment.proposal_draft_markdown)
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 hover:text-emerald-950"
                          >
                            {copiedKey === 'draft' ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Copiado</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copiar borrador</span>
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="rounded bg-white border border-emerald-200 text-slate-700 px-2.5 py-2 font-mono text-[10px] max-h-28 overflow-auto whitespace-pre-wrap">
                          {lastAmendment.proposal_draft_markdown}
                        </pre>
                      </div>

                      <Link
                        to={getConstitutionChangeInspectPath(projectKey, lastAmendment.change_ref)}
                        className="inline-flex items-center gap-1 font-semibold text-emerald-900 hover:text-emerald-950 underline"
                      >
                        <span>Inspeccionar Change</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </Link>
                    </div>
                  )}
                </Card>

                {/* Sections Index */}
                {sections.length > 0 && (
                  <Card
                    data-container="constitution-sections-nav"
                    className="p-4 border border-slate-200 bg-white shadow-sm"
                  >
                    <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Capítulos
                    </div>
                    <nav aria-label="Capítulos de la Constitución" className="flex flex-col gap-1 mt-1">
                      {sections.map((section) => {
                        const hint = getSectionNavHint(section, principles, prohibitionsCount);
                        const isProhibitions = /prohibici/i.test(section);
                        return (
                          <a
                            key={section}
                            href={`#${slugifySectionAnchor(section)}`}
                            onClick={handleSectionLinkClick}
                            className="px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-800 text-xs font-medium flex items-center justify-between gap-2 transition"
                          >
                            <span className="truncate">{section}</span>
                            {hint && (
                              <span
                                className={`font-mono text-[11px] shrink-0 ${
                                  isProhibitions ? 'text-red-600 font-semibold' : 'text-slate-500'
                                }`}
                              >
                                {hint}
                              </span>
                            )}
                          </a>
                        );
                      })}
                    </nav>
                  </Card>
                )}
              </aside>

              {/* Main Right Column */}
              <section className="lg:col-span-8 flex flex-col gap-5 min-w-0">
                {viewMode === 'raw' ? (
                  <Card
                    data-container="constitution-raw-markdown"
                    className="border border-slate-200 bg-white shadow-sm overflow-hidden"
                  >
                    <div className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-50 border-b border-slate-200">
                      <span className="font-mono text-xs font-semibold text-slate-800">
                        {data.rel_path || 'CONSTITUTION.md'} (Markdown raw)
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-xs gap-1.5"
                        onClick={() => void handleCopy('raw', data.content || '')}
                        disabled={!data.content}
                      >
                        {copiedKey === 'raw' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar</span>
                          </>
                        )}
                      </Button>
                    </div>
                    <pre className="p-5 text-xs font-mono text-slate-800 whitespace-pre-wrap overflow-x-auto leading-relaxed bg-slate-50/50">
                      {data.content || 'Sin contenido Markdown disponible.'}
                    </pre>
                  </Card>
                ) : (
                  <>
                    {/* Filter Toolbar */}
                    <div
                      data-container="constitution-filter-toolbar"
                      className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col gap-3 shadow-sm"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <div className="relative flex-1 min-w-[220px]">
                          <Search
                            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            type="search"
                            aria-label="Buscar principios o prohibiciones"
                            value={searchDraft}
                            onChange={(e) => setSearchDraft(e.target.value)}
                            placeholder="Buscar principio o prohibición (ej. D3, A4, SHA-256, RBAC)..."
                            className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 text-xs text-slate-900 placeholder:text-slate-400"
                          />
                        </div>
                        {hasDraftFilters && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleClearFilters}
                            className="text-xs h-9"
                          >
                            Limpiar filtros
                          </Button>
                        )}
                      </div>

                      <div
                        role="group"
                        aria-label="Filtrar por categoría constitucional"
                        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200/80"
                      >
                        {CONSTITUTION_CATEGORY_ORDER.map((categoryKey) => {
                          const meta = CONSTITUTION_CATEGORY_META[categoryKey];
                          const isActive = activeCategory === categoryKey;
                          const count = getCategoryCount(categoryKey);
                          return (
                            <button
                              key={categoryKey}
                              type="button"
                              aria-pressed={isActive}
                              onClick={() => setActiveCategory(categoryKey)}
                              className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition whitespace-nowrap ${
                                isActive
                                  ? meta.activePillClass
                                  : 'text-slate-600 hover:text-slate-900 border border-transparent'
                              }`}
                            >
                              <span>{meta.label}</span>
                              <span
                                className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${
                                  isActive
                                    ? 'bg-slate-100 text-slate-800'
                                    : 'bg-slate-200/80 text-slate-600'
                                }`}
                              >
                                {count}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Filtered Empty State */}
                    {hasActiveFilters &&
                    principles.length === 0 &&
                    prohibitions.length === 0 ? (
                      <Card
                        data-container="constitution-filtered-empty-state"
                        className="p-8 text-center border border-slate-200 bg-white space-y-3"
                      >
                        <p className="text-sm font-semibold text-slate-900">
                          Ningún principio o prohibición coincide con los filtros actuales.
                        </p>
                        <p className="text-xs text-slate-500">
                          Ajusta la categoría seleccionada o limpia el término de búsqueda para ver
                          toda la Constitución.
                        </p>
                        <div>
                          <Button variant="outline" size="sm" onClick={handleClearFilters}>
                            Limpiar filtros
                          </Button>
                        </div>
                      </Card>
                    ) : !hasActiveFilters &&
                      principles.length === 0 &&
                      prohibitions.length === 0 &&
                      data.content ? (
                      /* Fallback when has_constitution: true without parsed entries */
                      <div data-container="constitution-rules-list" className="space-y-4">
                        <div className="flex items-start gap-2.5 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
                          <BookOpen className="w-4 h-4 shrink-0 mt-0.5 text-sky-700" aria-hidden="true" />
                          <p>
                            Esta Constitución está indexada, pero no se detectaron principios ni
                            prohibiciones con el formato estructurado estándar. Se muestra el
                            documento completo.
                          </p>
                        </div>
                        <Card className="p-6 border border-slate-200 bg-white shadow-sm">
                          <SafeMarkdownContent content={data.content} />
                        </Card>
                      </div>
                    ) : (
                      /* Structured Rules List */
                      <div data-container="constitution-rules-list" className="flex flex-col gap-6">
                        {groupedPrinciples.map(([sectionTitle, sectionPrinciples]) => (
                          <div
                            key={sectionTitle}
                            id={slugifySectionAnchor(sectionTitle)}
                            className="flex flex-col gap-3 scroll-mt-24"
                          >
                            <h2 className="text-base font-semibold text-slate-900 px-1">
                              {sectionTitle}
                            </h2>
                            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 shadow-sm overflow-hidden">
                              {sectionPrinciples.map((principle) => {
                                const catMeta = getPrincipleCategoryMeta(
                                  principle.category as ConstitutionPrincipleCategory,
                                );
                                const principleStatus = getConstitutionStatusMeta(principle.status);
                                return (
                                  <article
                                    key={principle.id}
                                    data-container="constitution-principle-card"
                                    className="p-5 space-y-2"
                                  >
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span
                                        className={`px-2 py-0.5 rounded font-mono text-xs font-semibold border ${catMeta.badgeClass}`}
                                      >
                                        [{principle.id}]
                                      </span>
                                      <h3 className="text-sm font-semibold text-slate-900">
                                        {principle.title}
                                      </h3>
                                      {principle.status &&
                                        principle.status.toUpperCase() !== 'ACTIVE' && (
                                          <Badge
                                            variant="outline"
                                            className={`text-[10px] ${principleStatus.badgeClass}`}
                                          >
                                            {principleStatus.label}
                                          </Badge>
                                        )}
                                    </div>
                                    <SafeMarkdownContent
                                      content={principle.description}
                                      density="compact"
                                      className="text-slate-600"
                                    />
                                  </article>
                                );
                              })}
                            </div>
                          </div>
                        ))}

                        {prohibitions.length > 0 && (
                          <div
                            id={slugifySectionAnchor(prohibitionsSectionTitle)}
                            data-container="constitution-prohibitions-section"
                            className="flex flex-col gap-3 scroll-mt-24"
                          >
                            <div className="flex items-center gap-2 px-1">
                              <ShieldAlert className="w-4 h-4 text-red-600" aria-hidden="true" />
                              <h2 className="text-base font-semibold text-slate-900">
                                {prohibitionsSectionTitle}
                              </h2>
                            </div>
                            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 shadow-sm overflow-hidden">
                              {prohibitions.map((prohibition) => (
                                <article
                                  key={prohibition.id}
                                  data-container="constitution-prohibition-card"
                                  className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                                >
                                  <div className="flex items-start gap-3 min-w-0">
                                    <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-mono text-xs font-semibold shrink-0">
                                      {prohibition.id}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <SafeMarkdownContent
                                        content={prohibition.text}
                                        density="compact"
                                        className="text-slate-800"
                                      />
                                    </div>
                                  </div>
                                  {prohibition.references.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1 shrink-0 sm:justify-end">
                                      {prohibition.references.map((ref) => (
                                        <ConstitutionRuleChip
                                          key={`${prohibition.id}-${ref}`}
                                          code={ref}
                                          label={formatReferenceLabel(ref)}
                                          projectKey={projectKey}
                                          className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-medium border ${getReferenceChipClass(
                                            ref,
                                          )}`}
                                        />
                                      ))}
                                    </div>
                                  )}
                                </article>
                              ))}
                            </div>
                          </div>
                        )}

                        {governanceMarkdown && (
                          <div
                            id={slugifySectionAnchor(governanceSectionTitle)}
                            className="flex flex-col gap-3 scroll-mt-24"
                          >
                            <h2 className="text-base font-semibold text-slate-900 px-1">
                              {governanceSectionTitle}
                            </h2>
                            <Card className="p-5 border border-slate-200 bg-white shadow-sm">
                              <SafeMarkdownContent
                                content={governanceMarkdown}
                                className="text-slate-700"
                              />
                            </Card>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </section>
            </div>
          </>
        )}

      {/* Propose Amendment Dialog */}
      <ProposeAmendmentDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        projectKey={projectKey}
        repositoryName={data?.repository_name}
        sections={sections}
        onSubmit={(payload) => amendmentMutation.mutateAsync(payload)}
        onSuccess={(result) => setLastAmendment(result)}
      />
      </div>
    </ConstitutionReferenceProvider>
  );
};

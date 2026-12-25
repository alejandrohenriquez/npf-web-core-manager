import React from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, Kanban, Layers, RefreshCw } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { useChangeDetailQuery } from '../../hooks/useChangeDetailQuery';
import { useUserProfileQuery } from '../../hooks/useUserProfileQuery';
import { projectsService } from '../../services/projectsService';
import { OpenSpecStageKey } from '../openspec/OpenSpecArtifactGraph';
import { ConstitutionReferenceProvider } from '../constitution/ConstitutionReferenceProvider';
import { ChangeInspectPanel } from './ChangeInspectPanel';
import {
  canReviewArtifactsForProject,
  getStoryDetailPath,
  mapChangeDetailError,
  resolveArtifactPanelStage,
} from './changeFormatters';

const VALID_PANEL_STAGES = new Set<OpenSpecStageKey>(['proposal', 'specs', 'design', 'tasks']);

function parseInitialPanel(raw: string | null): OpenSpecStageKey | undefined {
  if (!raw) return undefined;
  const normalized = raw.trim().toLowerCase() as OpenSpecStageKey;
  return VALID_PANEL_STAGES.has(normalized) ? normalized : undefined;
}

export interface ChangeInspectViewProps {
  projectKey?: string;
  changeRef?: string;
}

export const ChangeInspectView: React.FC<ChangeInspectViewProps> = ({
  projectKey: propProjectKey,
  changeRef: propChangeRef,
}) => {
  const params = useParams<{ projectKey: string; ref: string }>();
  const [searchParams] = useSearchParams();
  const projectKey = propProjectKey || params.projectKey || '';
  const changeRef = propChangeRef || params.ref || '';

  const initialArtifactPath = searchParams.get('artifact')?.trim() || undefined;
  const initialPanel =
    parseInitialPanel(searchParams.get('panel')) || resolveArtifactPanelStage(initialArtifactPath);

  const encodedProjectKey = encodeURIComponent(projectKey);
  const changeQuery = useChangeDetailQuery(changeRef);
  const profileQuery = useUserProfileQuery();
  const projectQuery = useQuery({
    queryKey: ['project', projectKey],
    queryFn: () => projectsService.getProject(projectKey),
    enabled: Boolean(projectKey),
  });

  const change = changeQuery.data;
  const isArchived = projectQuery.data?.status === 'ARCHIVED';
  const canReviewByRole = canReviewArtifactsForProject(
    profileQuery.data,
    profileQuery.isError,
    projectKey,
  );
  const canReviewArtifacts = !profileQuery.isLoading && canReviewByRole;

  const readOnlyReason = isArchived
    ? 'Proyecto archivado en modo solo lectura: no se admiten aprobaciones ni solicitudes de cambios.'
    : profileQuery.isLoading
      ? 'Verificando permisos del usuario antes de habilitar revisiones...'
      : profileQuery.isError
        ? 'No se pudieron verificar tus permisos (modo solo lectura por seguridad).'
        : 'Modo solo lectura: se requiere rol ARCHITECT, OWNER o administrador del sistema para validar o solicitar cambios.';

  return (
    <ConstitutionReferenceProvider projectKey={projectKey}>
      <div className="space-y-5">
      <div
        data-container="change-inspect-header"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm"
      >
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to={`/projects/${encodedProjectKey}/changes`}
            className="p-1.5 rounded-lg hover:bg-slate-100 transition text-slate-500"
            title="Volver al Catálogo de Changes"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-slate-900 truncate">
              {change?.key ? `${change.key} — ` : ''}
              {change?.change_slug || changeRef || 'Inspección de Change'}
            </h1>
            <p className="text-xs text-slate-500">
              Proyecto <span className="font-mono font-semibold text-slate-700">{projectKey}</span>
              {change?.repository_name ? ` · ${change.repository_name}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {change?.story_key && (
            <Link to={getStoryDetailPath(projectKey, change.story_key)}>
              <Button variant="outline" size="sm" className="h-8 text-xs">
                Detalle Historia {change.story_key}
              </Button>
            </Link>
          )}
          <Link to={`/projects/${encodedProjectKey}/kanban`}>
            <Button variant="outline" size="sm" className="h-8 text-xs inline-flex items-center gap-1.5">
              <Kanban className="w-3.5 h-3.5" />
              <span>Tablero Kanban</span>
            </Button>
          </Link>
          <Link to={`/projects/${encodedProjectKey}/changes`}>
            <Button variant="outline" size="sm" className="h-8 text-xs inline-flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              <span>Catálogo de Changes</span>
            </Button>
          </Link>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void changeQuery.refetch()}
            disabled={changeQuery.isFetching}
            className="h-8 text-xs inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${changeQuery.isFetching ? 'animate-spin' : ''}`} />
            <span>Refrescar</span>
          </Button>
        </div>
      </div>

      {changeQuery.isLoading ? (
        <div
          data-container="change-inspect-loading-state"
          className="space-y-4 animate-pulse"
        >
          <div className="h-28 rounded-xl bg-slate-200/70" />
          <div className="h-14 rounded-xl bg-slate-200/60" />
          <div className="h-56 rounded-xl bg-slate-200/70" />
          <div className="h-56 rounded-xl bg-slate-200/60" />
        </div>
      ) : changeQuery.isError || !change ? (
        <div
          data-container="change-inspect-error-state"
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-6 text-center space-y-3"
        >
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-red-100 text-red-600 mx-auto">
            <AlertCircle className="w-5 h-5" />
          </div>
          <p className="text-sm font-medium text-red-800">
            {mapChangeDetailError(changeQuery.error)}
          </p>
          <div className="flex items-center justify-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void changeQuery.refetch()}
            >
              Reintentar
            </Button>
            <Link to={`/projects/${encodedProjectKey}/changes`}>
              <Button variant="primary" size="sm">
                Volver al catálogo
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <ChangeInspectPanel
          projectKey={projectKey}
          change={change}
          canReviewArtifacts={canReviewArtifacts}
          isArchived={isArchived}
          readOnlyReason={readOnlyReason}
          initialPanel={initialPanel}
          initialArtifactPath={initialArtifactPath}
        />
      )}
      </div>
    </ConstitutionReferenceProvider>
  );
};

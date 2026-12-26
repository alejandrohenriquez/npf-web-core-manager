import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  GitBranch,
  Link2,
  Loader2,
  Lock,
  Palette,
  Save,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Webhook,
} from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Dialog } from '../../components/ui/dialog';
import { Input, Textarea } from '../../components/ui/input';
import {
  useProjectSettingsQuery,
  useTestProjectTelegramMutation,
  useUpdateProjectMutation,
  useUpdateProjectSettingsMutation,
} from '../../hooks/useProjectSettingsQuery';
import {
  useRepositoriesMapQuery,
  useUpdateRepositoryMutation,
} from '../../hooks/useRepositoriesQuery';
import { useUserProfileQuery } from '../../hooks/useUserProfileQuery';
import { ApiError } from '../../services/apiClient';
import { projectsService } from '../../services/projectsService';
import {
  ApprovalMode,
  DependencyClosureMode,
  OpenApiCiValidationMode,
  ProjectRepository,
  ProjectSettingsResponse,
  ProjectSettingsUpdate,
  WebhookRetryPolicy,
} from '../../types';
import { SecretRotationField } from './SecretRotationField';
import {
  isSafeExternalHttpUrl,
  isWebOrStitchRepository,
  normalizeStitchProjectId,
  STITCH_PROJECT_URL_MAX_LENGTH,
  validateStitchProjectUrl,
} from '../projects/projectValidation';
import {
  canEditRepositoryStitchForProject,
  mapRepositoryLoadError,
  mapRepositoryStitchError,
} from '../projects/repositoryFormatters';

export const SETTINGS_MAX_LENGTHS = {
  github_org: 120,
  default_branch: 100,
  secret: 512,
  webhook_target_url: 500,
  telegram_chat_id: 120,
} as const;

const APPROVAL_MODE_OPTIONS: ReadonlyArray<{
  value: ApprovalMode;
  label: string;
  helper: string;
}> = [
  {
    value: 'HUMAN',
    label: 'Aprobación humana obligatoria (HUMAN)',
    helper: 'Requiere revisión manual desde la consola web antes de avanzar.',
  },
  {
    value: 'REVIEWER_AGENT',
    label: 'Agente revisor npf-reviewer-agent (REVIEWER_AGENT)',
    helper: 'Por defecto; permite revisión automática trazable por agente revisor.',
  },
  {
    value: 'AUTO_POLICY',
    label: 'Automática por política (AUTO_POLICY)',
    helper: 'Permite aprobación automática basada en políticas verificadas.',
  },
];

const VALID_APPROVAL_MODES: ReadonlySet<ApprovalMode> = new Set([
  'HUMAN',
  'REVIEWER_AGENT',
  'AUTO_POLICY',
]);

function normalizeApprovalMode(value: unknown): ApprovalMode {
  if (typeof value === 'string' && VALID_APPROVAL_MODES.has(value as ApprovalMode)) {
    return value as ApprovalMode;
  }
  return 'REVIEWER_AGENT';
}

const DEPENDENCY_CLOSURE_MODE_OPTIONS: ReadonlyArray<{
  value: DependencyClosureMode;
  label: string;
  helper: string;
}> = [
  {
    value: 'DONE_ONLY',
    label: 'Solo completadas o canceladas (DONE_ONLY)',
    helper:
      'Por defecto; aplica únicamente a dependencias entre Historias (story_dependencies), considerándolas cerradas en DONE o CANCELLED. No afecta a change_dependencies, que siempre cierran únicamente en ARCHIVED o CANCELLED.',
  },
  {
    value: 'INCLUDE_IN_REVIEW',
    label: 'Incluir en revisión (INCLUDE_IN_REVIEW)',
    helper:
      'Aplica únicamente a dependencias entre Historias (story_dependencies), considerándolas cerradas en DONE, CANCELLED o IN_REVIEW. No afecta a change_dependencies, que siempre cierran únicamente en ARCHIVED o CANCELLED.',
  },
];

const VALID_DEPENDENCY_CLOSURE_MODES: ReadonlySet<DependencyClosureMode> = new Set([
  'DONE_ONLY',
  'INCLUDE_IN_REVIEW',
]);

function normalizeDependencyClosureMode(value: unknown): DependencyClosureMode {
  if (
    typeof value === 'string' &&
    VALID_DEPENDENCY_CLOSURE_MODES.has(value as DependencyClosureMode)
  ) {
    return value as DependencyClosureMode;
  }
  return 'DONE_ONLY';
}

export interface SettingsFormState {
  github_org: string;
  default_branch: string;
  sync_prs_realtime: boolean;
  auto_tag_releases: boolean;
  openapi_ci_validation_mode: OpenApiCiValidationMode;
  webhook_retry_policy: WebhookRetryPolicy;
  block_applying_on_open_questions: boolean;
  verify_test_coverage_before_verifying: boolean;
  min_openspec_coverage_pct: string;
  block_merge_on_open_questions: boolean;
  approval_mode: ApprovalMode;
  dependency_closure_mode: DependencyClosureMode;
  constitution_template: string;
  webhook_target_url: string;
  alert_human_blockers: boolean;
  telegram_chat_id: string;
  telegram_notify_human_approvals: boolean;
  telegram_notify_blocking_questions: boolean;
  telegram_notify_pr_and_archive_summary: boolean;
}

export interface SecretDraftState {
  github_pat: string;
  clear_github_pat: boolean;
  webhook_hmac_secret: string;
  clear_webhook_hmac_secret: boolean;
  telegram_bot_token: string;
  clear_telegram_bot_token: boolean;
}

interface ProjectIdentityFormState {
  name: string;
  workspace_path: string;
  stitch_project_url: string;
}

interface InlineFeedback {
  kind: 'success' | 'error' | 'warning' | 'info';
  message: string;
}

const EMPTY_SECRETS: SecretDraftState = {
  github_pat: '',
  clear_github_pat: false,
  webhook_hmac_secret: '',
  clear_webhook_hmac_secret: false,
  telegram_bot_token: '',
  clear_telegram_bot_token: false,
};

function toSettingsFormState(settings: ProjectSettingsResponse): SettingsFormState {
  return {
    github_org: settings.github_org ?? '',
    default_branch: settings.default_branch ?? 'main',
    sync_prs_realtime: settings.sync_prs_realtime,
    auto_tag_releases: settings.auto_tag_releases,
    openapi_ci_validation_mode: settings.openapi_ci_validation_mode,
    webhook_retry_policy: settings.webhook_retry_policy,
    block_applying_on_open_questions: settings.block_applying_on_open_questions,
    verify_test_coverage_before_verifying: settings.verify_test_coverage_before_verifying,
    min_openspec_coverage_pct: String(settings.min_openspec_coverage_pct ?? 80),
    block_merge_on_open_questions: settings.block_merge_on_open_questions,
    approval_mode: normalizeApprovalMode(settings.approval_mode),
    dependency_closure_mode: normalizeDependencyClosureMode(settings.dependency_closure_mode),
    constitution_template: settings.constitution_template ?? '',
    webhook_target_url: settings.webhook_target_url ?? '',
    alert_human_blockers: settings.alert_human_blockers,
    telegram_chat_id: settings.telegram_chat_id ?? '',
    telegram_notify_human_approvals: settings.telegram_notify_human_approvals,
    telegram_notify_blocking_questions: settings.telegram_notify_blocking_questions,
    telegram_notify_pr_and_archive_summary: settings.telegram_notify_pr_and_archive_summary,
  };
}

function isValidHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

export function buildSettingsPatchPayload(
  initial: ProjectSettingsResponse,
  form: SettingsFormState,
  secrets: SecretDraftState,
): { payload: ProjectSettingsUpdate; errors: Record<string, string>; hasChanges: boolean } {
  const payload: ProjectSettingsUpdate = {};
  const errors: Record<string, string> = {};

  const githubOrg = form.github_org.trim();
  const normalizedGithubOrg = githubOrg || null;
  if (githubOrg.length > SETTINGS_MAX_LENGTHS.github_org) {
    errors.github_org = `La organización de GitHub no debe superar ${SETTINGS_MAX_LENGTHS.github_org} caracteres.`;
  } else if (normalizedGithubOrg !== (initial.github_org ?? null)) {
    payload.github_org = normalizedGithubOrg;
  }

  const defaultBranch = form.default_branch.trim();
  if (!defaultBranch) {
    errors.default_branch = 'La rama principal por defecto no puede estar vacía.';
  } else if (defaultBranch.length > SETTINGS_MAX_LENGTHS.default_branch) {
    errors.default_branch = `La rama principal no debe superar ${SETTINGS_MAX_LENGTHS.default_branch} caracteres.`;
  } else if (defaultBranch !== initial.default_branch) {
    payload.default_branch = defaultBranch;
  }

  if (secrets.clear_github_pat) {
    payload.github_pat = null;
  } else {
    const patDraft = secrets.github_pat.trim();
    if (patDraft.length > 0) {
      if (patDraft.length > SETTINGS_MAX_LENGTHS.secret) {
        errors.github_pat = `El Personal Access Token no debe superar ${SETTINGS_MAX_LENGTHS.secret} caracteres.`;
      } else {
        payload.github_pat = patDraft;
      }
    }
  }

  if (form.sync_prs_realtime !== initial.sync_prs_realtime) {
    payload.sync_prs_realtime = form.sync_prs_realtime;
  }
  if (form.auto_tag_releases !== initial.auto_tag_releases) {
    payload.auto_tag_releases = form.auto_tag_releases;
  }
  if (form.openapi_ci_validation_mode !== initial.openapi_ci_validation_mode) {
    payload.openapi_ci_validation_mode = form.openapi_ci_validation_mode;
  }
  if (form.webhook_retry_policy !== initial.webhook_retry_policy) {
    payload.webhook_retry_policy = form.webhook_retry_policy;
  }
  if (form.block_applying_on_open_questions !== initial.block_applying_on_open_questions) {
    payload.block_applying_on_open_questions = form.block_applying_on_open_questions;
  }
  if (
    form.verify_test_coverage_before_verifying !==
    initial.verify_test_coverage_before_verifying
  ) {
    payload.verify_test_coverage_before_verifying = form.verify_test_coverage_before_verifying;
  }

  const rawCoverage = form.min_openspec_coverage_pct.trim();
  const parsedCoverage = rawCoverage === '' ? Number.NaN : Number(rawCoverage);
  if (!Number.isFinite(parsedCoverage) || parsedCoverage < 0 || parsedCoverage > 100) {
    errors.min_openspec_coverage_pct =
      'El porcentaje mínimo de cobertura debe ser un número finito entre 0 y 100.';
  } else if (parsedCoverage !== initial.min_openspec_coverage_pct) {
    payload.min_openspec_coverage_pct = parsedCoverage;
  }

  if (form.block_merge_on_open_questions !== initial.block_merge_on_open_questions) {
    payload.block_merge_on_open_questions = form.block_merge_on_open_questions;
  }

  const initialApprovalMode = normalizeApprovalMode(initial.approval_mode);
  if (!VALID_APPROVAL_MODES.has(form.approval_mode)) {
    errors.approval_mode =
      'El modo de aprobación seleccionado no es válido. Elige HUMAN, REVIEWER_AGENT o AUTO_POLICY.';
  } else if (form.approval_mode !== initialApprovalMode) {
    payload.approval_mode = form.approval_mode;
  }

  const initialClosureMode = normalizeDependencyClosureMode(initial.dependency_closure_mode);
  if (!VALID_DEPENDENCY_CLOSURE_MODES.has(form.dependency_closure_mode)) {
    errors.dependency_closure_mode =
      'El modo de cierre de dependencias seleccionado no es válido. Elige DONE_ONLY o INCLUDE_IN_REVIEW.';
  } else if (form.dependency_closure_mode !== initialClosureMode) {
    payload.dependency_closure_mode = form.dependency_closure_mode;
  }

  const constitutionTemplate = form.constitution_template.trim() || null;
  if (constitutionTemplate !== (initial.constitution_template ?? null)) {
    payload.constitution_template = constitutionTemplate;
  }

  const webhookUrl = form.webhook_target_url.trim();
  const normalizedWebhookUrl = webhookUrl || null;
  if (webhookUrl.length > SETTINGS_MAX_LENGTHS.webhook_target_url) {
    errors.webhook_target_url = `La URL del webhook no debe superar ${SETTINGS_MAX_LENGTHS.webhook_target_url} caracteres.`;
  } else if (webhookUrl && !isValidHttpUrl(webhookUrl)) {
    errors.webhook_target_url =
      'La URL del webhook debe comenzar con http:// o https:// y tener un host válido.';
  } else if (normalizedWebhookUrl !== (initial.webhook_target_url ?? null)) {
    payload.webhook_target_url = normalizedWebhookUrl;
  }

  if (secrets.clear_webhook_hmac_secret) {
    payload.webhook_hmac_secret = null;
  } else {
    const hmacDraft = secrets.webhook_hmac_secret.trim();
    if (hmacDraft.length > 0) {
      if (hmacDraft.length > SETTINGS_MAX_LENGTHS.secret) {
        errors.webhook_hmac_secret = `El secreto HMAC no debe superar ${SETTINGS_MAX_LENGTHS.secret} caracteres.`;
      } else {
        payload.webhook_hmac_secret = hmacDraft;
      }
    }
  }

  if (form.alert_human_blockers !== initial.alert_human_blockers) {
    payload.alert_human_blockers = form.alert_human_blockers;
  }

  const telegramChatId = form.telegram_chat_id.trim();
  const normalizedChatId = telegramChatId || null;
  if (telegramChatId.length > SETTINGS_MAX_LENGTHS.telegram_chat_id) {
    errors.telegram_chat_id = `El Canal o Chat ID de Telegram no debe superar ${SETTINGS_MAX_LENGTHS.telegram_chat_id} caracteres.`;
  } else if (normalizedChatId !== (initial.telegram_chat_id ?? null)) {
    payload.telegram_chat_id = normalizedChatId;
  }

  if (secrets.clear_telegram_bot_token) {
    payload.telegram_bot_token = null;
  } else {
    const botTokenDraft = secrets.telegram_bot_token.trim();
    if (botTokenDraft.length > 0) {
      if (botTokenDraft.length > SETTINGS_MAX_LENGTHS.secret) {
        errors.telegram_bot_token = `El Bot Token no debe superar ${SETTINGS_MAX_LENGTHS.secret} caracteres.`;
      } else {
        payload.telegram_bot_token = botTokenDraft;
      }
    }
  }

  if (form.telegram_notify_human_approvals !== initial.telegram_notify_human_approvals) {
    payload.telegram_notify_human_approvals = form.telegram_notify_human_approvals;
  }
  if (form.telegram_notify_blocking_questions !== initial.telegram_notify_blocking_questions) {
    payload.telegram_notify_blocking_questions = form.telegram_notify_blocking_questions;
  }
  if (
    form.telegram_notify_pr_and_archive_summary !==
    initial.telegram_notify_pr_and_archive_summary
  ) {
    payload.telegram_notify_pr_and_archive_summary = form.telegram_notify_pr_and_archive_summary;
  }

  return {
    payload,
    errors,
    hasChanges: Object.keys(payload).length > 0,
  };
}

function sanitizeSafeDetail(detail: unknown): string | null {
  if (typeof detail !== 'string') return null;
  const trimmed = detail.trim();
  if (!trimmed) return null;
  return trimmed
    .replace(/\/bot[^/\s]+\//gi, '/bot[REDACTED]/')
    .replace(/\b\d{6,}:[A-Za-z0-9_-]{20,}\b/g, '[REDACTED]')
    .slice(0, 160);
}

function mapSaveSettingsError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED' || error.status === 503) {
      return 'No se pueden guardar ni rotar secretos porque NPF_SETTINGS_ENCRYPTION_KEY no está configurada o es inválida en el servidor.';
    }
    if (error.code === 'FORBIDDEN' || error.status === 403) {
      return 'No tienes permisos de propietario (OWNER) para modificar la configuración de este proyecto.';
    }
    if (error.code === 'VALIDATION_ERROR' || error.status === 422) {
      return 'Algunos valores no son válidos. Revisa el Chat ID (máx. 120 caracteres), la URL de webhook (http/https), la rama por defecto, el modo de aprobación, el modo de cierre de dependencias y el porcentaje de cobertura (0–100).';
    }
    return 'No se pudo guardar la configuración del proyecto. Verifica los datos e intenta nuevamente.';
  }
  return 'No se pudo conectar con el backend. Verifica la conectividad e intenta nuevamente.';
}

function mapTestTelegramError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'TELEGRAM_NOT_CONFIGURED' || error.status === 422) {
      return 'El canal de Telegram aún no está completo. Configura y guarda el Canal/Chat ID y el Bot Token antes de probar.';
    }
    if (error.code === 'TELEGRAM_DELIVERY_FAILED' || error.status === 502) {
      const safeDetail = sanitizeSafeDetail(error.detail);
      return safeDetail
        ? `No se pudo entregar el mensaje de prueba a Telegram (detalle: ${safeDetail}).`
        : 'No se pudo entregar el mensaje de prueba a Telegram.';
    }
    if (error.code === 'SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED' || error.status === 503) {
      return 'La clave de cifrado del servidor (NPF_SETTINGS_ENCRYPTION_KEY) no está configurada o no puede descifrar el token almacenado.';
    }
    if (error.code === 'FORBIDDEN' || error.status === 403) {
      return 'No tienes permisos de propietario (OWNER) para modificar la configuración ni probar el envío en este proyecto.';
    }
    return 'Ocurrió un error al probar el envío hacia Telegram.';
  }
  return 'No se pudo conectar con el backend. Verifica la conectividad e intenta nuevamente.';
}

function formatSentAt(isoValue: string): string {
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) {
    return isoValue;
  }
  return new Intl.DateTimeFormat('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

const FeedbackBanner: React.FC<{ feedback: InlineFeedback; containerName?: string }> = ({
  feedback,
  containerName,
}) => {
  const styles = {
    success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    error: 'border-red-200 bg-red-50 text-red-800',
    warning: 'border-amber-200 bg-amber-50 text-amber-800',
    info: 'border-indigo-200 bg-indigo-50 text-indigo-800',
  }[feedback.kind];

  const Icon =
    feedback.kind === 'success'
      ? CheckCircle2
      : feedback.kind === 'warning'
        ? AlertTriangle
        : AlertCircle;

  const iconColor = {
    success: 'text-emerald-600',
    error: 'text-red-600',
    warning: 'text-amber-600',
    info: 'text-indigo-600',
  }[feedback.kind];

  return (
    <div
      data-container={containerName}
      role={feedback.kind === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm ${styles}`}
    >
      <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} aria-hidden="true" />
      <span>{feedback.message}</span>
    </div>
  );
};

const NAV_ITEMS = [
  { id: 'sec-general', label: 'Identidad y Workspace', icon: SlidersHorizontal, danger: false },
  { id: 'sec-stitch', label: 'Aplicaciones Web (Stitch)', icon: Palette, danger: false },
  { id: 'sec-github', label: 'GitHub y Repositorios', icon: GitBranch, danger: false },
  { id: 'sec-openspec', label: 'Políticas OpenSpec', icon: ShieldCheck, danger: false },
  { id: 'sec-webhooks', label: 'Webhooks y Telegram', icon: Webhook, danger: false },
  { id: 'sec-danger', label: 'Zona de Peligro', icon: AlertTriangle, danger: true },
] as const;

export const ProjectSettingsView: React.FC = () => {
  const { projectKey = '' } = useParams<{ projectKey: string }>();
  const location = useLocation();

  const profileQuery = useUserProfileQuery();
  const projectQuery = useQuery({
    queryKey: ['project', projectKey],
    queryFn: () => projectsService.getProject(projectKey),
    enabled: !!projectKey,
  });
  const settingsQuery = useProjectSettingsQuery(projectKey);
  const repositoriesQuery = useRepositoriesMapQuery(projectKey);
  const updateProjectMutation = useUpdateProjectMutation(projectKey);
  const updateSettingsMutation = useUpdateProjectSettingsMutation(projectKey);
  const updateRepositoryMutation = useUpdateRepositoryMutation(projectKey);
  const testTelegramMutation = useTestProjectTelegramMutation(projectKey);

  const project = projectQuery.data;
  const settings = settingsQuery.data;

  const [activeAnchor, setActiveAnchor] = useState<string>('sec-general');
  const [projectForm, setProjectForm] = useState<ProjectIdentityFormState>({
    name: '',
    workspace_path: '',
    stitch_project_url: '',
  });
  const [form, setForm] = useState<SettingsFormState>({
    github_org: '',
    default_branch: 'main',
    sync_prs_realtime: false,
    auto_tag_releases: false,
    openapi_ci_validation_mode: 'contract_only',
    webhook_retry_policy: 'exponential',
    block_applying_on_open_questions: true,
    verify_test_coverage_before_verifying: false,
    min_openspec_coverage_pct: '80',
    block_merge_on_open_questions: true,
    approval_mode: 'REVIEWER_AGENT',
    dependency_closure_mode: 'DONE_ONLY',
    constitution_template: '',
    webhook_target_url: '',
    alert_human_blockers: true,
    telegram_chat_id: '',
    telegram_notify_human_approvals: true,
    telegram_notify_blocking_questions: true,
    telegram_notify_pr_and_archive_summary: false,
  });
  const [secrets, setSecrets] = useState<SecretDraftState>(EMPTY_SECRETS);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saveFeedback, setSaveFeedback] = useState<InlineFeedback | null>(null);
  const [telegramFeedback, setTelegramFeedback] = useState<InlineFeedback | null>(null);
  const [dangerFeedback, setDangerFeedback] = useState<InlineFeedback | null>(null);
  const [isArchiveDialogOpen, setIsArchiveDialogOpen] = useState(false);
  const [stitchDrafts, setStitchDrafts] = useState<Record<string, string>>({});
  const [stitchRowErrors, setStitchRowErrors] = useState<Record<string, string>>({});
  const [stitchRowFeedback, setStitchRowFeedback] = useState<Record<string, InlineFeedback>>({});
  const [savingStitchRepoId, setSavingStitchRepoId] = useState<string | null>(null);
  const [copiedStitchRepoId, setCopiedStitchRepoId] = useState<string | null>(null);

  const initializedProjectKeyRef = useRef<string>('');
  const initializedSettingsKeyRef = useRef<string>('');
  const syncedStitchIdsRef = useRef<Record<string, string>>({});
  const copyTimerRef = useRef<number | null>(null);

  const stitchRepositories = useMemo(() => {
    const raw = Array.isArray(repositoriesQuery.data) ? repositoriesQuery.data : [];
    return raw.filter((repo) => isWebOrStitchRepository(repo));
  }, [repositoriesQuery.data]);

  useEffect(() => {
    setStitchDrafts((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const repo of stitchRepositories) {
        const persisted = repo.stitch_project_id ?? '';
        const lastSynced = syncedStitchIdsRef.current[repo.id];
        if (lastSynced === undefined || (lastSynced !== persisted && prev[repo.id] === lastSynced)) {
          next[repo.id] = persisted;
          syncedStitchIdsRef.current[repo.id] = persisted;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [stitchRepositories]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (project && initializedProjectKeyRef.current !== projectKey) {
      setProjectForm({
        name: project.name ?? '',
        workspace_path: project.workspace_path ?? '',
        stitch_project_url: project.stitch_project_url ?? '',
      });
      initializedProjectKeyRef.current = projectKey;
    }
  }, [project, projectKey]);

  useEffect(() => {
    if (settings && initializedSettingsKeyRef.current !== projectKey) {
      setForm(toSettingsFormState(settings));
      setSecrets(EMPTY_SECRETS);
      setFieldErrors({});
      setSaveFeedback(null);
      setTelegramFeedback(null);
      setDangerFeedback(null);
      initializedSettingsKeyRef.current = projectKey;
    }
  }, [settings, projectKey]);

  useEffect(() => {
    if (projectQuery.isLoading || settingsQuery.isLoading || !project || !settings) {
      return;
    }
    const rawHash = location.hash?.replace(/^#/, '').trim();
    if (!rawHash) return;
    setActiveAnchor(rawHash);
    const target = document.getElementById(rawHash);
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.hash, projectQuery.isLoading, settingsQuery.isLoading, project, settings]);

  const canEditSettings = useMemo(() => {
    if (profileQuery.isLoading || profileQuery.isError || !profileQuery.data || !projectKey) {
      return false;
    }
    if (profileQuery.data.is_system_admin) {
      return true;
    }
    const targetKey = projectKey.toUpperCase();
    return profileQuery.data.project_memberships.some(
      (membership) =>
        membership.project_key.toUpperCase() === targetKey && membership.role === 'OWNER',
    );
  }, [profileQuery.isLoading, profileQuery.isError, profileQuery.data, projectKey]);

  const isArchived = project?.status === 'ARCHIVED';
  const canEditStitchRepos =
    !profileQuery.isLoading &&
    canEditRepositoryStitchForProject(
      profileQuery.data,
      profileQuery.isError,
      projectKey,
      isArchived,
    );

  const isSaving = updateProjectMutation.isPending || updateSettingsMutation.isPending;
  const controlsDisabled = !canEditSettings || isSaving;

  const hasUnsavedTelegramChanges = useMemo(() => {
    if (!settings) return false;
    const draftChatId = form.telegram_chat_id.trim() || null;
    const persistedChatId = settings.telegram_chat_id ?? null;
    return (
      draftChatId !== persistedChatId ||
      secrets.telegram_bot_token.trim().length > 0 ||
      secrets.clear_telegram_bot_token
    );
  }, [settings, form.telegram_chat_id, secrets.telegram_bot_token, secrets.clear_telegram_bot_token]);

  const telegramStatusBadge = useMemo(() => {
    const hasChat = Boolean(settings?.telegram_chat_id && settings.telegram_chat_id.trim());
    const hasToken = Boolean(settings?.has_telegram_bot_token);
    if (hasChat && hasToken) {
      return {
        label: 'Telegram conectado',
        variant: 'success' as const,
        dotClass: 'bg-emerald-500',
      };
    }
    if (hasChat || hasToken) {
      return {
        label: 'Configuración incompleta',
        variant: 'warning' as const,
        dotClass: 'bg-amber-500',
      };
    }
    return {
      label: 'Sin configurar',
      variant: 'secondary' as const,
      dotClass: 'bg-slate-400',
    };
  }, [settings?.telegram_chat_id, settings?.has_telegram_bot_token]);

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!canEditSettings || !settings || !project) return;

    setSaveFeedback(null);
    const nextErrors: Record<string, string> = {};

    const trimmedName = projectForm.name.trim();
    const trimmedWorkspace = projectForm.workspace_path.trim();
    const stitchValidation = validateStitchProjectUrl(projectForm.stitch_project_url);
    const projectPayload: Partial<{
      name: string;
      workspace_path: string | null;
      stitch_project_url: string | null;
    }> = {};

    if (!trimmedName) {
      nextErrors.name = 'El nombre del proyecto no puede estar vacío.';
    } else if (trimmedName !== project.name) {
      projectPayload.name = trimmedName;
    }

    const currentWorkspace = project.workspace_path ?? '';
    if (trimmedWorkspace !== currentWorkspace) {
      projectPayload.workspace_path = trimmedWorkspace || null;
    }

    const currentStitchUrl = project.stitch_project_url ?? null;
    if (stitchValidation.error) {
      nextErrors.stitch_project_url = stitchValidation.error;
    } else if (stitchValidation.value !== currentStitchUrl) {
      projectPayload.stitch_project_url = stitchValidation.value;
    }

    const { payload: settingsPayload, errors: settingsErrors, hasChanges: hasSettingsChanges } =
      buildSettingsPatchPayload(settings, form, secrets);

    Object.assign(nextErrors, settingsErrors);

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setSaveFeedback({
        kind: 'error',
        message: 'Revisa los campos marcados antes de guardar los cambios.',
      });
      return;
    }

    setFieldErrors({});
    const hasProjectChanges = Object.keys(projectPayload).length > 0;

    if (!hasProjectChanges && !hasSettingsChanges) {
      setSaveFeedback({
        kind: 'info',
        message: 'No hay cambios pendientes por guardar.',
      });
      return;
    }

    try {
      if (hasProjectChanges) {
        const updatedProject = await updateProjectMutation.mutateAsync(projectPayload);
        setProjectForm({
          name: updatedProject.name ?? '',
          workspace_path: updatedProject.workspace_path ?? '',
          stitch_project_url: updatedProject.stitch_project_url ?? '',
        });
      }

      if (hasSettingsChanges) {
        const updatedSettings = await updateSettingsMutation.mutateAsync(settingsPayload);
        setForm(toSettingsFormState(updatedSettings));
        setSecrets(EMPTY_SECRETS);
      }

      setSaveFeedback({
        kind: 'success',
        message: 'Cambios guardados correctamente.',
      });
    } catch (err) {
      setSaveFeedback({
        kind: 'error',
        message: mapSaveSettingsError(err),
      });
    }
  };

  const handleTestTelegram = async () => {
    if (!canEditSettings || testTelegramMutation.isPending) return;
    setTelegramFeedback(null);

    try {
      const res = await testTelegramMutation.mutateAsync();
      setTelegramFeedback({
        kind: 'success',
        message: `Mensaje de prueba enviado a ${res.chat_id} (${formatSentAt(res.sent_at)}).`,
      });
    } catch (err) {
      setTelegramFeedback({
        kind: 'error',
        message: mapTestTelegramError(err),
      });
    }
  };

  const handleConfirmArchive = async () => {
    if (!canEditSettings || updateProjectMutation.isPending) return;
    setDangerFeedback(null);

    try {
      await updateProjectMutation.mutateAsync({ status: 'ARCHIVED' });
      setIsArchiveDialogOpen(false);
      setDangerFeedback({
        kind: 'success',
        message: `El proyecto ${projectKey} ha sido archivado en modo solo lectura.`,
      });
    } catch (err) {
      setIsArchiveDialogOpen(false);
      setDangerFeedback({
        kind: 'error',
        message: mapSaveSettingsError(err),
      });
    }
  };

  const handleRetryLoad = () => {
    void projectQuery.refetch();
    void settingsQuery.refetch();
  };

  const handleSaveRepoStitch = async (repo: ProjectRepository) => {
    if (!canEditStitchRepos || savingStitchRepoId) return;
    const draft = stitchDrafts[repo.id] ?? '';
    const validation = normalizeStitchProjectId(draft);
    if (validation.error) {
      setStitchRowErrors((prev) => ({ ...prev, [repo.id]: validation.error! }));
      return;
    }
    setStitchRowErrors((prev) => {
      const next = { ...prev };
      delete next[repo.id];
      return next;
    });
    setStitchRowFeedback((prev) => {
      const next = { ...prev };
      delete next[repo.id];
      return next;
    });
    setSavingStitchRepoId(repo.id);
    try {
      const updated = await updateRepositoryMutation.mutateAsync({
        repoRef: repo.name,
        payload: { stitch_project_id: validation.value },
      });
      const persisted = updated.stitch_project_id ?? '';
      syncedStitchIdsRef.current[repo.id] = persisted;
      setStitchDrafts((prev) => ({ ...prev, [repo.id]: persisted }));
      setStitchRowFeedback((prev) => ({
        ...prev,
        [repo.id]: {
          kind: 'success',
          message: persisted
            ? `Vinculado a ${persisted}.`
            : 'Repositorio desvinculado de Stitch.',
        },
      }));
    } catch (err) {
      setStitchRowFeedback((prev) => ({
        ...prev,
        [repo.id]: { kind: 'error', message: mapRepositoryStitchError(err) },
      }));
    } finally {
      setSavingStitchRepoId(null);
    }
  };

  const handleUnlinkRepoStitch = async (repo: ProjectRepository) => {
    if (!canEditStitchRepos || savingStitchRepoId || !repo.stitch_project_id) return;
    setStitchRowErrors((prev) => {
      const next = { ...prev };
      delete next[repo.id];
      return next;
    });
    setStitchRowFeedback((prev) => {
      const next = { ...prev };
      delete next[repo.id];
      return next;
    });
    setSavingStitchRepoId(repo.id);
    try {
      await updateRepositoryMutation.mutateAsync({
        repoRef: repo.name,
        payload: { stitch_project_id: null },
      });
      syncedStitchIdsRef.current[repo.id] = '';
      setStitchDrafts((prev) => ({ ...prev, [repo.id]: '' }));
      setStitchRowFeedback((prev) => ({
        ...prev,
        [repo.id]: { kind: 'success', message: 'Repositorio desvinculado de Stitch.' },
      }));
    } catch (err) {
      setStitchRowFeedback((prev) => ({
        ...prev,
        [repo.id]: { kind: 'error', message: mapRepositoryStitchError(err) },
      }));
    } finally {
      setSavingStitchRepoId(null);
    }
  };

  const handleCopyRepoStitchId = async (repo: ProjectRepository) => {
    const idToCopy = repo.stitch_project_id?.trim();
    if (!idToCopy) return;
    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
      setStitchRowFeedback((prev) => ({
        ...prev,
        [repo.id]: {
          kind: 'error',
          message: 'El portapapeles no está disponible en este navegador.',
        },
      }));
      return;
    }
    try {
      await navigator.clipboard.writeText(idToCopy);
      setCopiedStitchRepoId(repo.id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedStitchRepoId(null), 1500);
    } catch {
      setStitchRowFeedback((prev) => ({
        ...prev,
        [repo.id]: {
          kind: 'error',
          message: 'No se pudo copiar el ID al portapapeles.',
        },
      }));
    }
  };

  if (projectQuery.isLoading || settingsQuery.isLoading) {
    return (
      <div
        data-container="settings-view"
        className="p-12 text-center text-slate-500 flex items-center justify-center gap-2"
      >
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        <span>Cargando configuración de {projectKey}...</span>
      </div>
    );
  }

  if (projectQuery.isError || settingsQuery.isError || !project || !settings) {
    return (
      <div data-container="settings-view" className="max-w-3xl mx-auto space-y-4">
        <Link
          to={`/projects/${projectKey}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-700"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Volver al Cockpit</span>
        </Link>
        <FeedbackBanner
          feedback={{
            kind: 'error',
            message:
              'No se pudo cargar la configuración del proyecto. Verifica la conectividad con el servidor e intenta nuevamente.',
          }}
        />
        <Button type="button" variant="outline" size="sm" onClick={handleRetryLoad}>
          Reintentar
        </Button>
      </div>
    );
  }

  const projectStatusBadge =
    project.status === 'ACTIVE'
      ? { label: 'Activo', variant: 'success' as const }
      : project.status === 'ARCHIVED'
        ? { label: 'Archivado', variant: 'secondary' as const }
        : { label: 'Pausado', variant: 'warning' as const };

  const readOnlyReason = profileQuery.isLoading
    ? 'Verificando tus permisos en este proyecto. Los controles de edición permanecerán deshabilitados hasta confirmar tu rol.'
    : profileQuery.isError
      ? 'No se pudieron verificar tus permisos (GET /api/v1/users/me). Por seguridad, la vista se mantiene en modo solo lectura.'
      : 'Solo los usuarios con rol OWNER en este proyecto o Administradores del Sistema pueden editar la configuración, rotar secretos o probar el envío de Telegram.';

  return (
    <div data-container="settings-view" className="space-y-6 pb-8">
      {/* Project Context Header Strip */}
      <div
        data-container="settings-header"
        className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 px-5 py-4 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
      >
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <Link
            to={`/projects/${projectKey}`}
            aria-label="Volver al Cockpit"
            className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </Link>
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-indigo-700 text-white tracking-wide shrink-0">
              {project.key}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-none">
                  Configuración del Proyecto
                </h1>
                <span className="hidden sm:inline font-mono text-xs text-indigo-800 truncate">
                  {project.name}
                  {project.workspace_path ? ` · ${project.workspace_path}` : ''}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Identidad, credenciales de GitHub, políticas OpenSpec, webhooks y canal de Telegram del proyecto.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start lg:self-auto shrink-0">
          {saveFeedback?.kind === 'success' && (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold border border-emerald-200"
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cambios guardados</span>
            </span>
          )}
          <Button
            type="button"
            variant="primary"
            disabled={controlsDisabled}
            aria-busy={isSaving}
            onClick={() => void handleSave()}
            className="gap-2"
          >
            {isSaving ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-4 h-4" aria-hidden="true" />
            )}
            <span>Guardar cambios</span>
          </Button>
        </div>
      </div>

      {/* Inline Save Error / Info Feedback */}
      {saveFeedback && saveFeedback.kind !== 'success' && (
        <FeedbackBanner feedback={saveFeedback} />
      )}

      {/* Read-only RBAC Banner (fail-closed) */}
      {!canEditSettings && (
        <div
          data-container="settings-readonly-banner"
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
          <div>
            <span className="font-semibold">Modo solo lectura. </span>
            <span>{readOnlyReason}</span>
          </div>
        </div>
      )}

      {/* 2-Column Settings Layout */}
      <form onSubmit={(e) => void handleSave(e)} noValidate>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Anchor Navigation */}
          <aside
            data-container="settings-nav"
            aria-label="Secciones de configuración"
            className="lg:col-span-3 flex flex-col gap-1 bg-white border border-slate-200 rounded-xl p-3 shadow-sm lg:sticky lg:top-20"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeAnchor === item.id;
              return (
                <React.Fragment key={item.id}>
                  {item.danger && <div className="my-1 border-t border-slate-200" />}
                  <a
                    href={`#${item.id}`}
                    onClick={() => setActiveAnchor(item.id)}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      item.danger
                        ? 'text-red-700 hover:bg-red-50'
                        : isActive
                          ? 'bg-indigo-50 text-indigo-700 font-semibold'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </a>
                </React.Fragment>
              );
            })}
          </aside>

          {/* Right Settings Cards */}
          <div className="lg:col-span-9 flex flex-col gap-6">
            {/* 1. Identidad y Workspace */}
            <Card
              id="sec-general"
              data-container="settings-general-card"
              className="p-6 scroll-mt-20"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Identidad y Workspace</h2>
                  <p className="text-sm text-slate-500">
                    Datos base del proyecto y ruta raíz monitoreada por CORE MANAGER.
                  </p>
                </div>
                <Badge variant={projectStatusBadge.variant}>{projectStatusBadge.label}</Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="proj-name" className="block text-xs font-semibold text-slate-700">
                    Nombre del proyecto
                  </label>
                  <Input
                    id="proj-name"
                    name="name"
                    type="text"
                    value={projectForm.name}
                    disabled={controlsDisabled}
                    onChange={(e) => {
                      clearFieldError('name');
                      setProjectForm((prev) => ({ ...prev, name: e.target.value }));
                    }}
                  />
                  {fieldErrors.name && (
                    <p role="alert" className="text-xs text-red-700 font-medium">
                      {fieldErrors.name}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="proj-code" className="block text-xs font-semibold text-slate-700">
                    Prefijo / Código
                  </label>
                  <Input
                    id="proj-code"
                    name="key"
                    type="text"
                    value={project.key}
                    readOnly
                    className="bg-slate-100 text-slate-600 cursor-not-allowed font-mono"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label htmlFor="proj-path" className="block text-xs font-semibold text-slate-700">
                    Ruta del workspace local
                  </label>
                  <Input
                    id="proj-path"
                    name="workspace_path"
                    type="text"
                    value={projectForm.workspace_path}
                    disabled={controlsDisabled}
                    placeholder="/workspace/mi-proyecto"
                    className="font-mono text-xs"
                    onChange={(e) =>
                      setProjectForm((prev) => ({ ...prev, workspace_path: e.target.value }))
                    }
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="proj-stitch"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      URL de proyecto Stitch{' '}
                      <span className="text-slate-400 font-normal">(opcional)</span>
                    </label>
                    {isSafeExternalHttpUrl(projectForm.stitch_project_url) && (
                      <a
                        href={projectForm.stitch_project_url.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"
                      >
                        <span>Abrir en Stitch</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                  <Input
                    id="proj-stitch"
                    name="stitch_project_url"
                    type="url"
                    maxLength={STITCH_PROJECT_URL_MAX_LENGTH}
                    value={projectForm.stitch_project_url}
                    disabled={controlsDisabled}
                    placeholder="https://stitch.withgoogle.com/projects/..."
                    className="font-mono text-xs"
                    onChange={(e) => {
                      clearFieldError('stitch_project_url');
                      setProjectForm((prev) => ({ ...prev, stitch_project_url: e.target.value }));
                    }}
                  />
                  {fieldErrors.stitch_project_url ? (
                    <p role="alert" className="text-xs text-red-700 font-medium">
                      {fieldErrors.stitch_project_url}
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Campo legado de compatibilidad ([S3]). Para múltiples apps web, gestiona cada{' '}
                      <span className="font-mono">stitch_project_id</span> en la sección{' '}
                      <a href="#sec-stitch" className="text-indigo-700 hover:underline">
                        Aplicaciones Web (Stitch)
                      </a>
                      .
                    </p>
                  )}
                </div>
              </div>
            </Card>

            {/* 1.5 Aplicaciones Web y Proyectos Google Stitch */}
            {(() => {
              const linkedCount = stitchRepositories.filter((r) =>
                Boolean(r.stitch_project_id?.trim()),
              ).length;
              const webRowsCount = stitchRepositories.filter((r) => r.repo_type === 'WEB').length;
              const allRowsAreWeb = webRowsCount === stitchRepositories.length;
              const countBadgeLabel = allRowsAreWeb
                ? `${linkedCount} de ${stitchRepositories.length} apps WEB vinculadas`
                : `${linkedCount} de ${stitchRepositories.length} repositorios vinculados`;

              return (
                <Card
                  id="sec-stitch"
                  data-container="settings-stitch-repositories-card"
                  className="p-0 overflow-hidden scroll-mt-20"
                >
                  <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                        <Palette className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="text-lg font-semibold text-slate-900">
                          Aplicaciones Web y Proyectos Google Stitch
                        </h2>
                        <p className="text-xs text-slate-500">
                          Vincula un <span className="font-mono">stitch_project_id</span> independiente por repositorio web/UI.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {!repositoriesQuery.isLoading && !repositoriesQuery.isError && (
                        <Badge
                          variant={linkedCount === stitchRepositories.length && stitchRepositories.length > 0 ? 'success' : 'secondary'}
                          className="text-[11px]"
                        >
                          {countBadgeLabel}
                        </Badge>
                      )}
                      <Badge variant="outline" className="text-[11px] bg-slate-50 text-slate-700 border-slate-200">
                        Editable: OWNER / Admin
                      </Badge>
                    </div>
                  </div>

                  {isArchived && (
                    <div
                      role="status"
                      className="px-6 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center gap-2 text-xs text-amber-900"
                    >
                      <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                      <span>Proyecto archivado en modo solo lectura: los vínculos Stitch no pueden modificarse.</span>
                    </div>
                  )}

                  {repositoriesQuery.isLoading ? (
                    <div className="p-8 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Cargando repositorios web...</span>
                    </div>
                  ) : repositoriesQuery.isError ? (
                    <div className="p-6 space-y-3">
                      <FeedbackBanner
                        feedback={{
                          kind: 'error',
                          message: mapRepositoryLoadError(
                            repositoriesQuery.error,
                            'los repositorios del proyecto',
                          ),
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void repositoriesQuery.refetch()}
                      >
                        Reintentar
                      </Button>
                    </div>
                  ) : stitchRepositories.length === 0 ? (
                    <div className="p-8 text-center space-y-2">
                      <p className="text-sm font-medium text-slate-700">
                        No hay repositorios WEB ni con vínculo Stitch registrados en {project.key}.
                      </p>
                      <Link
                        to={`/projects/${encodeURIComponent(projectKey)}/repositories`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"
                      >
                        <span>Ir al Mapa de Repositorios</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200">
                      {stitchRepositories.map((repo) => {
                        const rawId = repo.stitch_project_id?.trim() || null;
                        const rawUrl = repo.stitch_project_url?.trim() || null;
                        const normalizedBackendUrl = rawUrl
                          ? normalizeStitchProjectId(rawUrl)
                          : null;
                        const hasUnsafeRowUrl = Boolean(
                          rawUrl &&
                            (!isSafeExternalHttpUrl(rawUrl) ||
                              !normalizedBackendUrl ||
                              normalizedBackendUrl.error !== null),
                        );
                        const safeRowUrl =
                          rawId &&
                          rawUrl &&
                          isSafeExternalHttpUrl(rawUrl) &&
                          normalizedBackendUrl &&
                          normalizedBackendUrl.error === null
                            ? normalizedBackendUrl.url
                            : null;
                        const draft = stitchDrafts[repo.id] ?? rawId ?? '';
                        const draftValidation = normalizeStitchProjectId(draft);
                        const rowError =
                          stitchRowErrors[repo.id] ??
                          (draft.trim() ? draftValidation.error : null);
                        const rowFeedback = stitchRowFeedback[repo.id];
                        const isRowSaving = savingStitchRepoId === repo.id;
                        const isUnlinkedWeb = !rawId && repo.repo_type === 'WEB';

                        return (
                          <div
                            key={repo.id}
                            className={`px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start ${
                              isUnlinkedWeb ? 'bg-amber-50/40' : 'bg-white'
                            }`}
                          >
                            <div className="lg:col-span-3 min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-semibold text-slate-900 break-all">
                                  {repo.name}
                                </span>
                                <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">
                                  {repo.repo_type}
                                </span>
                              </div>
                              {rawId ? (
                                <Badge variant="success" className="text-[10px]">
                                  Vinculado
                                </Badge>
                              ) : (
                                <Badge
                                  variant={isUnlinkedWeb ? 'warning' : 'secondary'}
                                  className="text-[10px]"
                                >
                                  Sin vincular
                                </Badge>
                              )}
                            </div>

                            <div className="lg:col-span-5 space-y-1.5">
                              <Input
                                id={`stitch-repo-${repo.id}`}
                                type="text"
                                aria-label={`Stitch Project ID de ${repo.name}`}
                                maxLength={STITCH_PROJECT_URL_MAX_LENGTH}
                                value={draft}
                                disabled={!canEditStitchRepos || isRowSaving}
                                placeholder="Ej. 3433082274676256234 o https://stitch.withgoogle.com/projects/..."
                                className="h-9 font-mono text-xs bg-white"
                                onChange={(e) => {
                                  const nextVal = e.target.value;
                                  setStitchDrafts((prev) => ({ ...prev, [repo.id]: nextVal }));
                                  setStitchRowErrors((prev) => {
                                    if (!(repo.id in prev)) return prev;
                                    const next = { ...prev };
                                    delete next[repo.id];
                                    return next;
                                  });
                                  setStitchRowFeedback((prev) => {
                                    if (!(repo.id in prev)) return prev;
                                    const next = { ...prev };
                                    delete next[repo.id];
                                    return next;
                                  });
                                }}
                              />
                              {rowError ? (
                                <p role="alert" className="text-[11px] font-medium text-red-700">
                                  {rowError}
                                </p>
                              ) : draft.trim() && draftValidation.url ? (
                                <p className="flex items-center gap-1 font-mono text-[11px] text-indigo-700 break-all">
                                  <Link2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                  <span>{draftValidation.url}</span>
                                </p>
                              ) : isUnlinkedWeb ? (
                                <p className="text-[11px] text-amber-800">
                                  Recomendado antes de planificar UI (gate [A4]).
                                </p>
                              ) : null}
                              {hasUnsafeRowUrl && (
                                <p className="text-[11px] font-medium text-amber-700">
                                  URL no segura omitida
                                </p>
                              )}
                              {rowFeedback && (
                                <p
                                  role={rowFeedback.kind === 'error' ? 'alert' : 'status'}
                                  className={`text-[11px] font-medium ${
                                    rowFeedback.kind === 'success'
                                      ? 'text-emerald-700'
                                      : 'text-red-700'
                                  }`}
                                >
                                  {rowFeedback.message}
                                </p>
                              )}
                            </div>

                            <div className="lg:col-span-4 flex flex-wrap items-center lg:justify-end gap-1.5">
                              {safeRowUrl && (
                                <a
                                  href={safeRowUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Abrir ${repo.name} en Stitch`}
                                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100"
                                >
                                  <span>Abrir</span>
                                  <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                                </a>
                              )}
                              {rawId && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  aria-label={`Copiar Stitch ID de ${repo.name}`}
                                  onClick={() => void handleCopyRepoStitchId(repo)}
                                  className="h-8 text-xs gap-1 bg-white"
                                >
                                  {copiedStitchRepoId === repo.id ? (
                                    <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                                  ) : (
                                    <Copy className="w-3 h-3" aria-hidden="true" />
                                  )}
                                  <span>{copiedStitchRepoId === repo.id ? 'Copiado' : 'Copiar'}</span>
                                </Button>
                              )}
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={
                                  !canEditStitchRepos ||
                                  isRowSaving ||
                                  Boolean(draft.trim() && draftValidation.error)
                                }
                                onClick={() => void handleSaveRepoStitch(repo)}
                                className="h-8 text-xs gap-1"
                              >
                                {isRowSaving && (
                                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                                )}
                                <span>{rawId ? 'Guardar' : 'Vincular'}</span>
                              </Button>
                              {rawId && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={!canEditStitchRepos || isRowSaving}
                                  onClick={() => void handleUnlinkRepoStitch(repo)}
                                  className="h-8 text-xs border-red-200 text-red-700 hover:bg-red-50"
                                >
                                  Desvincular
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                    <span>
                      Compatibilidad legado (<span className="font-mono">[S3]</span>):{' '}
                      <span className="font-mono">projects.stitch_project_url</span> se conserva intacto en{' '}
                      <a href="#sec-general" className="text-indigo-700 hover:underline">
                        Identidad y Workspace
                      </a>
                      .
                    </span>
                    <span className="font-mono px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-700 text-[10px]">
                      LEGACY
                    </span>
                  </div>
                </Card>
              );
            })()}

            {/* 2. GitHub y Repositorios */}
            <Card
              id="sec-github"
              data-container="settings-github-card"
              className="p-6 scroll-mt-20"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">GitHub y Repositorios</h2>
                  <p className="text-sm text-slate-500">
                    Autenticación y sincronización de ramas, Pull Requests y versiones de artefactos.
                  </p>
                </div>
                <Link
                  to={`/projects/${projectKey}/changes`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"
                >
                  <span>Ver repositorios</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
                <div className="space-y-1.5">
                  <label htmlFor="gh-org" className="block text-xs font-semibold text-slate-700">
                    Organización de GitHub <span className="text-slate-400 font-normal">(opcional)</span>
                  </label>
                  <Input
                    id="gh-org"
                    name="github_org"
                    type="text"
                    maxLength={SETTINGS_MAX_LENGTHS.github_org}
                    value={form.github_org}
                    disabled={controlsDisabled}
                    placeholder="Sin organización (cuenta personal)"
                    className="font-mono text-xs"
                    onChange={(e) => {
                      clearFieldError('github_org');
                      setForm((prev) => ({ ...prev, github_org: e.target.value }));
                    }}
                  />
                  {fieldErrors.github_org ? (
                    <p role="alert" className="text-xs text-red-700 font-medium">
                      {fieldErrors.github_org}
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Opcional si trabajas con repositorios de tu cuenta personal.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="gh-branch" className="block text-xs font-semibold text-slate-700">
                    Rama principal por defecto
                  </label>
                  <Input
                    id="gh-branch"
                    name="default_branch"
                    type="text"
                    maxLength={SETTINGS_MAX_LENGTHS.default_branch}
                    value={form.default_branch}
                    disabled={controlsDisabled}
                    className="font-mono text-xs"
                    onChange={(e) => {
                      clearFieldError('default_branch');
                      setForm((prev) => ({ ...prev, default_branch: e.target.value }));
                    }}
                  />
                  {fieldErrors.default_branch && (
                    <p role="alert" className="text-xs text-red-700 font-medium">
                      {fieldErrors.default_branch}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <SecretRotationField
                    id="gh-token"
                    name="github_pat"
                    label="Personal Access Token (GitHub PAT)"
                    hasSecret={settings.has_github_pat}
                    maskedValue={settings.github_pat_masked}
                    draftValue={secrets.github_pat}
                    onDraftChange={(val) => {
                      clearFieldError('github_pat');
                      setSecrets((prev) => ({ ...prev, github_pat: val }));
                    }}
                    clearRequested={secrets.clear_github_pat}
                    onClearToggle={(clear) => {
                      clearFieldError('github_pat');
                      setSecrets((prev) => ({ ...prev, clear_github_pat: clear }));
                    }}
                    disabled={controlsDisabled}
                    clearButtonLabel="Limpiar token"
                    maxLength={SETTINGS_MAX_LENGTHS.secret}
                    placeholder="Ingresa nuevo GitHub PAT para rotar"
                    helperText="El token se cifra con Fernet en servidor y nunca se devuelve en texto plano."
                    error={fieldErrors.github_pat}
                  />
                </div>
              </div>

              <div className="flex flex-col divide-y divide-slate-200 border-t border-slate-200">
                <label
                  htmlFor="sync-prs-realtime"
                  className="py-3.5 flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-medium text-slate-900">
                      Sincronizar estado de Pull Requests en tiempo real
                    </div>
                    <div className="text-xs text-slate-500">
                      Actualiza checks de CI y revisiones en el Mapa de Repositorios y Catálogo de Changes.
                    </div>
                  </div>
                  <input
                    id="sync-prs-realtime"
                    name="sync_prs_realtime"
                    type="checkbox"
                    checked={form.sync_prs_realtime}
                    disabled={controlsDisabled}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, sync_prs_realtime: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50 shrink-0"
                  />
                </label>

                <label
                  htmlFor="auto-tag-releases"
                  className="py-3.5 flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-medium text-slate-900">
                      Etiquetar automáticamente versiones de artefacto OpenSpec
                    </div>
                    <div className="text-xs text-slate-500">
                      Crea tags semánticos al archivar una historia en el pipeline.
                    </div>
                  </div>
                  <input
                    id="auto-tag-releases"
                    name="auto_tag_releases"
                    type="checkbox"
                    checked={form.auto_tag_releases}
                    disabled={controlsDisabled}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, auto_tag_releases: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50 shrink-0"
                  />
                </label>
              </div>
            </Card>

            {/* 3. Políticas OpenSpec */}
            <Card
              id="sec-openspec"
              data-container="settings-openspec-card"
              className="p-6 scroll-mt-20"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Políticas OpenSpec</h2>
                  <p className="text-sm text-slate-500">
                    Reglas de validación de contratos y compuertas de calidad para cambios generados por agentes.
                  </p>
                </div>
                <Badge variant="outline" className="font-mono text-[11px] bg-indigo-50 text-indigo-700 border-indigo-200">
                  OpenSpec
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
                <div className="space-y-1.5">
                  <label htmlFor="openapi-policy" className="block text-xs font-semibold text-slate-700">
                    Validación OpenAPI 3.1 en CI
                  </label>
                  <select
                    id="openapi-policy"
                    name="openapi_ci_validation_mode"
                    value={form.openapi_ci_validation_mode}
                    disabled={controlsDisabled}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        openapi_ci_validation_mode: e.target.value as OpenApiCiValidationMode,
                      }))
                    }
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="contract_only">
                      Solo fallar en errores de contrato (permitir warnings)
                    </option>
                    <option value="strict">Modo estricto (fallar ante cualquier warning)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="retry-policy" className="block text-xs font-semibold text-slate-700">
                    Política de reintentos Webhook (5xx)
                  </label>
                  <select
                    id="retry-policy"
                    name="webhook_retry_policy"
                    value={form.webhook_retry_policy}
                    disabled={controlsDisabled}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        webhook_retry_policy: e.target.value as WebhookRetryPolicy,
                      }))
                    }
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="exponential">Backoff exponencial (1s, 4s, 16s · máx. 3)</option>
                    <option value="linear">Backoff lineal (5s fijos · máx. 5)</option>
                    <option value="dlq">Sin reintentos (enviar directo a DLQ)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="min-openspec-coverage"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Cobertura mínima OpenSpec (%)
                  </label>
                  <Input
                    id="min-openspec-coverage"
                    name="min_openspec_coverage_pct"
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={form.min_openspec_coverage_pct}
                    disabled={controlsDisabled}
                    onChange={(e) => {
                      clearFieldError('min_openspec_coverage_pct');
                      setForm((prev) => ({
                        ...prev,
                        min_openspec_coverage_pct: e.target.value,
                      }));
                    }}
                  />
                  {fieldErrors.min_openspec_coverage_pct && (
                    <p role="alert" className="text-xs text-red-700 font-medium">
                      {fieldErrors.min_openspec_coverage_pct}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="approval-mode"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Modo de aprobación de artefactos
                  </label>
                  <select
                    id="approval-mode"
                    name="approval_mode"
                    value={form.approval_mode}
                    disabled={controlsDisabled}
                    onChange={(e) => {
                      clearFieldError('approval_mode');
                      setForm((prev) => ({
                        ...prev,
                        approval_mode: e.target.value as ApprovalMode,
                      }));
                    }}
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {APPROVAL_MODE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.approval_mode ? (
                    <p role="alert" className="text-xs text-red-700 font-medium">
                      {fieldErrors.approval_mode}
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      {
                        (
                          APPROVAL_MODE_OPTIONS.find((opt) => opt.value === form.approval_mode) ??
                          APPROVAL_MODE_OPTIONS[1]
                        ).helper
                      }
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label
                    htmlFor="dependency-closure-mode"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Modo de cierre de dependencias entre Historias
                  </label>
                  <select
                    id="dependency-closure-mode"
                    name="dependency_closure_mode"
                    value={form.dependency_closure_mode}
                    disabled={controlsDisabled || isArchived}
                    onChange={(e) => {
                      clearFieldError('dependency_closure_mode');
                      setForm((prev) => ({
                        ...prev,
                        dependency_closure_mode: e.target.value as DependencyClosureMode,
                      }));
                    }}
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {DEPENDENCY_CLOSURE_MODE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.dependency_closure_mode ? (
                    <p role="alert" className="text-xs text-red-700 font-medium">
                      {fieldErrors.dependency_closure_mode}
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      {
                        (
                          DEPENDENCY_CLOSURE_MODE_OPTIONS.find(
                            (opt) => opt.value === form.dependency_closure_mode,
                          ) ?? DEPENDENCY_CLOSURE_MODE_OPTIONS[0]
                        ).helper
                      }
                    </p>
                  )}
                  {isArchived && (
                    <p className="text-[11px] text-amber-800 font-medium">
                      Proyecto archivado en modo solo lectura: esta política no puede modificarse.
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label
                    htmlFor="constitution-template"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Plantilla de Constitución <span className="text-slate-400 font-normal">(opcional)</span>
                  </label>
                  <Textarea
                    id="constitution-template"
                    name="constitution_template"
                    rows={3}
                    value={form.constitution_template}
                    disabled={controlsDisabled}
                    placeholder="Define lineamientos o plantilla base para nuevas constituciones..."
                    className="font-mono text-xs"
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, constitution_template: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="flex flex-col divide-y divide-slate-200 border-t border-slate-200">
                <label
                  htmlFor="block-applying-open-questions"
                  className="py-3.5 flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-medium text-slate-900">
                      Bloquear transición a APPLYING si hay preguntas OPEN
                    </div>
                    <div className="text-xs text-slate-500">
                      Exige respuesta humana en la Bandeja de Preguntas antes de aplicar código.
                    </div>
                  </div>
                  <input
                    id="block-applying-open-questions"
                    name="block_applying_on_open_questions"
                    type="checkbox"
                    checked={form.block_applying_on_open_questions}
                    disabled={controlsDisabled}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        block_applying_on_open_questions: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50 shrink-0"
                  />
                </label>

                <label
                  htmlFor="verify-test-coverage"
                  className="py-3.5 flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-medium text-slate-900">
                      Verificar cobertura de tests tras cada change
                    </div>
                    <div className="text-xs text-slate-500">
                      Ejecuta la suite de verificación antes de marcar el change como VERIFYING.
                    </div>
                  </div>
                  <input
                    id="verify-test-coverage"
                    name="verify_test_coverage_before_verifying"
                    type="checkbox"
                    checked={form.verify_test_coverage_before_verifying}
                    disabled={controlsDisabled}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        verify_test_coverage_before_verifying: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50 shrink-0"
                  />
                </label>

                <label
                  htmlFor="block-merge-open-questions"
                  className="py-3.5 flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-medium text-slate-900">
                      Bloquear merge si hay preguntas abiertas
                    </div>
                    <div className="text-xs text-slate-500">
                      Impide aprobar o fusionar Pull Requests mientras existan dudas sin resolver.
                    </div>
                  </div>
                  <input
                    id="block-merge-open-questions"
                    name="block_merge_on_open_questions"
                    type="checkbox"
                    checked={form.block_merge_on_open_questions}
                    disabled={controlsDisabled}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        block_merge_on_open_questions: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50 shrink-0"
                  />
                </label>
              </div>
            </Card>

            {/* 4. Webhooks, Telegram y Alertas */}
            <Card
              id="sec-webhooks"
              data-container="settings-webhooks-card"
              className="p-6 scroll-mt-20"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    Webhooks, Telegram y Alertas
                  </h2>
                  <p className="text-sm text-slate-500">
                    Destino de eventos de telemetría y canal de Telegram del proyecto para validaciones humanas.
                  </p>
                </div>
                <Badge
                  variant={telegramStatusBadge.variant}
                  className="gap-1.5 font-mono text-[11px]"
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${telegramStatusBadge.dotClass}`}
                    aria-hidden="true"
                  />
                  <span>{telegramStatusBadge.label}</span>
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <label
                    htmlFor="webhook-url"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    URL de receptor de eventos
                  </label>
                  <Input
                    id="webhook-url"
                    name="webhook_target_url"
                    type="url"
                    maxLength={SETTINGS_MAX_LENGTHS.webhook_target_url}
                    value={form.webhook_target_url}
                    disabled={controlsDisabled}
                    placeholder="https://telemetry.npfactory.internal/hooks/openspec"
                    className="font-mono text-xs"
                    onChange={(e) => {
                      clearFieldError('webhook_target_url');
                      setForm((prev) => ({ ...prev, webhook_target_url: e.target.value }));
                    }}
                  />
                  {fieldErrors.webhook_target_url && (
                    <p role="alert" className="text-xs text-red-700 font-medium">
                      {fieldErrors.webhook_target_url}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <SecretRotationField
                    id="webhook-secret"
                    name="webhook_hmac_secret"
                    label="Secreto de firma HMAC-SHA256"
                    hasSecret={settings.has_webhook_hmac_secret}
                    maskedValue={settings.webhook_hmac_secret_masked}
                    draftValue={secrets.webhook_hmac_secret}
                    onDraftChange={(val) => {
                      clearFieldError('webhook_hmac_secret');
                      setSecrets((prev) => ({ ...prev, webhook_hmac_secret: val }));
                    }}
                    clearRequested={secrets.clear_webhook_hmac_secret}
                    onClearToggle={(clear) => {
                      clearFieldError('webhook_hmac_secret');
                      setSecrets((prev) => ({ ...prev, clear_webhook_hmac_secret: clear }));
                    }}
                    disabled={controlsDisabled}
                    clearButtonLabel="Limpiar secreto"
                    maxLength={SETTINGS_MAX_LENGTHS.secret}
                    placeholder="Ingresa nuevo secreto HMAC para rotar"
                    error={fieldErrors.webhook_hmac_secret}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="alert-human-blockers"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <span className="text-sm font-medium text-slate-800">
                      Alertar bloqueos humanos
                    </span>
                    <input
                      id="alert-human-blockers"
                      name="alert_human_blockers"
                      type="checkbox"
                      checked={form.alert_human_blockers}
                      disabled={controlsDisabled}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, alert_human_blockers: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50 shrink-0"
                    />
                  </label>
                </div>
              </div>

              {/* Subsección: Canal de Telegram del Proyecto */}
              <div
                data-container="settings-telegram-card"
                className="mt-6 pt-6 border-t border-slate-200 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                      <Send className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-slate-900">
                        Canal de Telegram del Proyecto ({project.key})
                      </h3>
                      <p className="text-xs text-slate-500">
                        Cada proyecto informa en su propio canal cuando surge una validación o aprobación humana.
                      </p>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!canEditSettings || testTelegramMutation.isPending}
                    aria-busy={testTelegramMutation.isPending}
                    onClick={() => void handleTestTelegram()}
                    className="gap-1.5 shrink-0"
                  >
                    {testTelegramMutation.isPending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{testTelegramMutation.isPending ? 'Enviando...' : 'Probar envío'}</span>
                  </Button>
                </div>

                {hasUnsavedTelegramChanges && (
                  <FeedbackBanner
                    feedback={{
                      kind: 'warning',
                      message:
                        'Tienes cambios de Telegram sin guardar. "Probar envío" valida la configuración actualmente guardada en el servidor; guarda los cambios primero para probar los nuevos valores.',
                    }}
                  />
                )}

                {telegramFeedback && (
                  <FeedbackBanner
                    feedback={telegramFeedback}
                    containerName="settings-telegram-feedback"
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="tg-channel"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Canal o Chat ID de Telegram
                    </label>
                    <Input
                      id="tg-channel"
                      name="telegram_chat_id"
                      type="text"
                      maxLength={SETTINGS_MAX_LENGTHS.telegram_chat_id}
                      value={form.telegram_chat_id}
                      disabled={controlsDisabled}
                      placeholder="@canal_proyecto o -100..."
                      className="font-mono text-xs"
                      onChange={(e) => {
                        clearFieldError('telegram_chat_id');
                        setForm((prev) => ({ ...prev, telegram_chat_id: e.target.value }));
                      }}
                    />
                    {fieldErrors.telegram_chat_id ? (
                      <p role="alert" className="text-xs text-red-700 font-medium">
                        {fieldErrors.telegram_chat_id}
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-500">
                        Canal exclusivo de {project.name} (máx. 120 caracteres; deja vacío para limpiar).
                      </p>
                    )}
                  </div>

                  <div>
                    <SecretRotationField
                      id="tg-bot-token"
                      name="telegram_bot_token"
                      label="Bot Token (Telegram Bot API)"
                      hasSecret={settings.has_telegram_bot_token}
                      maskedValue={settings.telegram_bot_token_masked}
                      draftValue={secrets.telegram_bot_token}
                      onDraftChange={(val) => {
                        clearFieldError('telegram_bot_token');
                        setSecrets((prev) => ({ ...prev, telegram_bot_token: val }));
                      }}
                      clearRequested={secrets.clear_telegram_bot_token}
                      onClearToggle={(clear) => {
                        clearFieldError('telegram_bot_token');
                        setSecrets((prev) => ({ ...prev, clear_telegram_bot_token: clear }));
                      }}
                      disabled={controlsDisabled}
                      clearButtonLabel="Limpiar token"
                      maxLength={SETTINGS_MAX_LENGTHS.secret}
                      placeholder="Ingresa nuevo Bot Token para rotar"
                      error={fieldErrors.telegram_bot_token}
                    />
                  </div>
                </div>

                <div className="flex flex-col divide-y divide-slate-200 border-t border-slate-200">
                  <label
                    htmlFor="tg-notify-human-approvals"
                    className="py-3 flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div>
                      <div className="text-sm font-medium text-slate-900">
                        Notificar validaciones humanas y aprobaciones pendientes
                      </div>
                      <div className="text-xs text-slate-500">
                        Envía un aviso inmediato cuando un change requiere revisión o aprobación humana.
                      </div>
                    </div>
                    <input
                      id="tg-notify-human-approvals"
                      name="telegram_notify_human_approvals"
                      type="checkbox"
                      checked={form.telegram_notify_human_approvals}
                      disabled={controlsDisabled}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          telegram_notify_human_approvals: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50 shrink-0"
                    />
                  </label>

                  <label
                    htmlFor="tg-notify-blocking-questions"
                    className="py-3 flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div>
                      <div className="text-sm font-medium text-slate-900">
                        Notificar preguntas abiertas bloqueantes (OPEN)
                      </div>
                      <div className="text-xs text-slate-500">
                        Avisa en el canal cuando un agente detiene la ejecución esperando respuesta técnica.
                      </div>
                    </div>
                    <input
                      id="tg-notify-blocking-questions"
                      name="telegram_notify_blocking_questions"
                      type="checkbox"
                      checked={form.telegram_notify_blocking_questions}
                      disabled={controlsDisabled}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          telegram_notify_blocking_questions: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50 shrink-0"
                    />
                  </label>

                  <label
                    htmlFor="tg-notify-pr-archive"
                    className="py-3 flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div>
                      <div className="text-sm font-medium text-slate-900">
                        Resumen de PRs listos y changes archivados
                      </div>
                      <div className="text-xs text-slate-500">
                        Publica un resumen informativo cuando un Pull Request pasa CI o se archiva una historia.
                      </div>
                    </div>
                    <input
                      id="tg-notify-pr-archive"
                      name="telegram_notify_pr_and_archive_summary"
                      type="checkbox"
                      checked={form.telegram_notify_pr_and_archive_summary}
                      disabled={controlsDisabled}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          telegram_notify_pr_and_archive_summary: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50 shrink-0"
                    />
                  </label>
                </div>
              </div>
            </Card>

            {/* 5. Zona de Peligro */}
            <Card
              id="sec-danger"
              data-container="settings-danger-card"
              className="p-6 border-red-200 scroll-mt-20 space-y-4"
            >
              {dangerFeedback && <FeedbackBanner feedback={dangerFeedback} />}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-red-700">Zona de Peligro</h2>
                  <p className="text-sm text-slate-500">
                    Archiva el proyecto {project.key} en modo solo lectura dentro de CORE MANAGER.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={!canEditSettings || project.status === 'ARCHIVED' || updateProjectMutation.isPending}
                  onClick={() => setIsArchiveDialogOpen(true)}
                  className="gap-2 border-red-300 text-red-700 hover:bg-red-600 hover:text-white hover:border-red-600"
                >
                  <Archive className="w-4 h-4" aria-hidden="true" />
                  <span>Archivar proyecto {project.key}</span>
                </Button>
              </div>
            </Card>
          </div>
        </div>
      </form>

      {/* Archive confirmation dialog */}
      <Dialog
        open={isArchiveDialogOpen}
        onClose={() => setIsArchiveDialogOpen(false)}
        title={`Confirmar archivado de ${project.key}`}
        containerName="archive-project-dialog"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Al archivar el proyecto <strong className="font-mono text-slate-900">{project.key}</strong>{' '}
            ({project.name}), su estado pasará a <strong className="font-mono">ARCHIVED</strong> en modo solo lectura.
          </p>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={updateProjectMutation.isPending}
              onClick={() => setIsArchiveDialogOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={updateProjectMutation.isPending}
              onClick={() => void handleConfirmArchive()}
              className="gap-1.5"
            >
              {updateProjectMutation.isPending && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>Confirmar archivado</span>
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  GitBranch,
  Info,
  Link2,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input, Textarea } from '../../components/ui/input';
import { useConstitutionTemplatesQuery } from '../../hooks/useConstitutionTemplatesQuery';
import { ApiError } from '../../services/apiClient';
import { projectsService } from '../../services/projectsService';
import {
  ConstitutionTemplateResponse,
  ProjectBootstrapRequest,
  ProjectBootstrapResponse,
  ProjectRepository,
  WatcherSyncStatus,
} from '../../types';
import { useAuth } from '../auth/AuthContext';
import {
  GITHUB_ORG_MAX_LENGTH,
  isValidProjectKey,
  normalizeProjectKey,
  normalizeStitchProjectId,
  PROJECT_NAME_MAX_LENGTH,
  REPO_NAME_MAX_LENGTH,
  REPO_PATH_MAX_LENGTH,
  STITCH_PROJECT_URL_MAX_LENGTH,
  TELEGRAM_CHAT_ID_MAX_LENGTH,
  validateStitchProjectUrl,
  WORKSPACE_PATH_MAX_LENGTH,
} from './projectValidation';
import { formatShortStitchId } from './repositoryFormatters';

type WizardStep = 1 | 2 | 3 | 4;
type RepoType = ProjectRepository['repo_type'];

interface DraftRepository {
  name: string;
  repo_type: RepoType;
  repo_path: string;
  stitch_project_id: string;
}

const REPO_TYPES: RepoType[] = [
  'SERVICE',
  'BFF',
  'WEB',
  'WORKER',
  'JOB',
  'CLI',
  'LIB',
  'DOC',
  'INFRA',
  'MCP',
  'TOOL',
  'TEMPLATE',
  'OTHER',
];

const STEP_DEFINITIONS: Array<{ step: WizardStep; label: string }> = [
  { step: 1, label: 'Identidad' },
  { step: 2, label: 'Repositorios' },
  { step: 3, label: 'OpenSpec' },
  { step: 4, label: 'Revisión' },
];

const REPO_NAME_FORMAT_REGEX = /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)?$/;

function sanitizeBootstrapError(error: unknown, projectKey: string): string {
  if (error instanceof ApiError) {
    if (error.code === 'PROJECT_ALREADY_EXISTS' || error.status === 409) {
      return `Ya existe un proyecto registrado con la clave ${projectKey}.`;
    }
    if (error.code === 'FORBIDDEN' || error.status === 403) {
      return 'Se requieren privilegios de Administrador del Sistema para crear proyectos.';
    }
    if (error.code === 'SETTINGS_ENCRYPTION_KEY_NOT_CONFIGURED' || error.status === 503) {
      return 'La clave de cifrado del servidor (NPF_SETTINGS_ENCRYPTION_KEY) no está configurada.';
    }
    if (error.code === 'VALIDATION_ERROR' || error.status === 422) {
      return 'Verifica los datos ingresados (clave, nombre, ruta del workspace, URL Stitch, Chat ID, repositorios duplicados o cobertura OpenSpec).';
    }
    if (error.status >= 500) {
      return 'Error interno del servidor al crear el proyecto. Tus datos se conservan para reintentar.';
    }
    return 'No se pudo completar el registro del proyecto. Revisa los datos e intenta nuevamente.';
  }
  return 'No se pudo conectar con el servidor para crear el proyecto. Tus datos se conservan para reintentar.';
}

function getWatcherSyncMeta(status: WatcherSyncStatus): {
  title: string;
  containerClass: string;
  iconClass: string;
  titleClass: string;
  textClass: string;
  kind: 'success' | 'info' | 'neutral' | 'warning';
} {
  switch (status) {
    case 'SYNCED':
      return {
        title: 'Proyecto creado y workspace sincronizado con npf-watcher',
        containerClass: 'border-emerald-200 bg-emerald-50',
        iconClass: 'text-emerald-600',
        titleClass: 'text-emerald-900',
        textClass: 'text-emerald-800',
        kind: 'success',
      };
    case 'QUEUED':
      return {
        title: 'Proyecto creado — sincronización en cola en npf-watcher',
        containerClass: 'border-indigo-200 bg-indigo-50',
        iconClass: 'text-indigo-600',
        titleClass: 'text-indigo-900',
        textClass: 'text-indigo-800',
        kind: 'info',
      };
    case 'SKIPPED':
      return {
        title: 'Proyecto creado — sincronización inicial omitida',
        containerClass: 'border-slate-200 bg-slate-50',
        iconClass: 'text-slate-600',
        titleClass: 'text-slate-900',
        textClass: 'text-slate-700',
        kind: 'neutral',
      };
    case 'NOT_CONFIGURED':
    case 'WORKSPACE_NOT_FOUND':
    case 'UNREACHABLE':
      return {
        title: 'Proyecto creado — la sincronización inicial de npf-watcher requiere revisión',
        containerClass: 'border-amber-200 bg-amber-50',
        iconClass: 'text-amber-600',
        titleClass: 'text-amber-900',
        textClass: 'text-amber-800',
        kind: 'warning',
      };
  }
}

export const ProjectWizardView: React.FC = () => {
  const { user } = useAuth();
  const isSystemAdmin = Boolean(user?.is_system_admin);
  const queryClient = useQueryClient();

  const [currentStep, setCurrentStep] = useState<WizardStep>(1);
  const [maxVisitedStep, setMaxVisitedStep] = useState<WizardStep>(1);

  // Step 1: Identity & Workspace
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [workspacePath, setWorkspacePath] = useState('');
  const [stitchProjectUrl, setStitchProjectUrl] = useState('');
  const [telegramChatId, setTelegramChatId] = useState('');
  const [description, setDescription] = useState('');

  // Step 2: Repositories (local format validation only)
  const [githubOrg, setGithubOrg] = useState('');
  const [repoNameDraft, setRepoNameDraft] = useState('');
  const [repoTypeDraft, setRepoTypeDraft] = useState<RepoType>('SERVICE');
  const [repoPathDraft, setRepoPathDraft] = useState('');
  const [repoStitchDraft, setRepoStitchDraft] = useState('');
  const [repoStitchDraftError, setRepoStitchDraftError] = useState<string | null>(null);
  const [repoDraftError, setRepoDraftError] = useState<string | null>(null);
  const [repositories, setRepositories] = useState<DraftRepository[]>([]);

  // Step 3: OpenSpec & Constitution
  const templatesQuery = useConstitutionTemplatesQuery(isSystemAdmin);
  const templates = templatesQuery.data ?? [];
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [coveragePct, setCoveragePct] = useState<string>('80');
  const [blockMergeOnOpenQuestions, setBlockMergeOnOpenQuestions] = useState(true);
  const hasUserSelectedTemplateRef = useRef(false);

  // Validation & Submission state
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [bootstrapResult, setBootstrapResult] = useState<ProjectBootstrapResponse | null>(null);

  useEffect(() => {
    if (hasUserSelectedTemplateRef.current || templates.length === 0) return;
    const defaultTemplate = templates.find((tpl) => tpl.is_default) ?? templates[0];
    setSelectedTemplateId(defaultTemplate.id);
    setCoveragePct(String(defaultTemplate.default_policies.min_openspec_coverage_pct));
    setBlockMergeOnOpenQuestions(defaultTemplate.default_policies.block_merge_on_open_questions);
    hasUserSelectedTemplateRef.current = true;
  }, [templates]);

  const normalizedKey = normalizeProjectKey(key);
  const repoStitchDraftValidation = useMemo(
    () => normalizeStitchProjectId(repoStitchDraft),
    [repoStitchDraft],
  );
  const selectedTemplate = useMemo<ConstitutionTemplateResponse | null>(
    () => templates.find((tpl) => tpl.id === selectedTemplateId) ?? null,
    [templates, selectedTemplateId],
  );

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!(field in prev)) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSelectTemplate = (tpl: ConstitutionTemplateResponse) => {
    hasUserSelectedTemplateRef.current = true;
    setSelectedTemplateId(tpl.id);
    setCoveragePct(String(tpl.default_policies.min_openspec_coverage_pct));
    setBlockMergeOnOpenQuestions(tpl.default_policies.block_merge_on_open_questions);
    clearFieldError('coverage');
  };

  const handleClearTemplate = () => {
    hasUserSelectedTemplateRef.current = true;
    setSelectedTemplateId(null);
  };

  const validateStep1 = (): boolean => {
    const errors: Record<string, string> = {};
    const trimmedName = name.trim();
    if (!trimmedName) {
      errors.name = 'El nombre del proyecto es obligatorio.';
    } else if (trimmedName.length > PROJECT_NAME_MAX_LENGTH) {
      errors.name = `El nombre del proyecto no debe superar ${PROJECT_NAME_MAX_LENGTH} caracteres.`;
    }

    if (!normalizedKey) {
      errors.key = 'La clave del proyecto es obligatoria.';
    } else if (!isValidProjectKey(normalizedKey)) {
      errors.key =
        'La clave debe iniciar con letra mayúscula y tener entre 2 y 10 caracteres alfanuméricos (ej. PBC, NPF).';
    }

    const trimmedWorkspace = workspacePath.trim();
    if (trimmedWorkspace.length > WORKSPACE_PATH_MAX_LENGTH) {
      errors.workspace_path = `La ruta del workspace no debe superar ${WORKSPACE_PATH_MAX_LENGTH} caracteres.`;
    }

    const stitchValidation = validateStitchProjectUrl(stitchProjectUrl);
    if (stitchValidation.error) {
      errors.stitch_project_url = stitchValidation.error;
    }

    const trimmedTelegram = telegramChatId.trim();
    if (trimmedTelegram.length > TELEGRAM_CHAT_ID_MAX_LENGTH) {
      errors.telegram_chat_id = `El canal o Chat ID de Telegram no debe superar ${TELEGRAM_CHAT_ID_MAX_LENGTH} caracteres.`;
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setBannerError('Revisa los campos marcados en Identidad y Workspace antes de continuar.');
      return false;
    }
    setBannerError(null);
    return true;
  };

  const validateStep2 = (): boolean => {
    const errors: Record<string, string> = {};
    if (githubOrg.trim().length > GITHUB_ORG_MAX_LENGTH) {
      errors.github_org = `La organización de GitHub no debe superar ${GITHUB_ORG_MAX_LENGTH} caracteres.`;
    }

    const seen = new Set<string>();
    for (const repo of repositories) {
      const lowered = repo.name.toLowerCase();
      if (seen.has(lowered)) {
        errors.repositories = `Repositorio duplicado en la lista: ${repo.name}.`;
        break;
      }
      seen.add(lowered);
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setBannerError('Revisa la configuración de repositorios antes de continuar.');
      return false;
    }
    setBannerError(null);
    return true;
  };

  const validateStep3 = (): boolean => {
    const errors: Record<string, string> = {};
    const trimmed = coveragePct.trim();
    const parsed = trimmed === '' ? Number.NaN : Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      errors.coverage =
        'La cobertura mínima OpenSpec debe ser un número finito entre 0 y 100.';
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setBannerError('Revisa el porcentaje de cobertura mínima OpenSpec antes de continuar.');
      return false;
    }
    setBannerError(null);
    return true;
  };

  const handleAddRepository = () => {
    setRepoDraftError(null);
    setRepoStitchDraftError(null);
    const trimmedName = repoNameDraft.trim();
    const trimmedPath = repoPathDraft.trim();

    if (!trimmedName) {
      setRepoDraftError('Ingresa el nombre del repositorio (ej. od-org/pbc-api-gateway).');
      return;
    }
    if (trimmedName.length > REPO_NAME_MAX_LENGTH) {
      setRepoDraftError(`El nombre del repositorio no debe superar ${REPO_NAME_MAX_LENGTH} caracteres.`);
      return;
    }
    if (!REPO_NAME_FORMAT_REGEX.test(trimmedName)) {
      setRepoDraftError(
        'Formato inválido. Usa "nombre-repo" o "org/nombre-repo" sin espacios ni barras extra.',
      );
      return;
    }
    if (trimmedPath.length > REPO_PATH_MAX_LENGTH) {
      setRepoDraftError(`La ruta del repositorio no debe superar ${REPO_PATH_MAX_LENGTH} caracteres.`);
      return;
    }
    if (repositories.some((repo) => repo.name.toLowerCase() === trimmedName.toLowerCase())) {
      setRepoDraftError(
        `Ya agregaste un repositorio con el nombre "${trimmedName}" (comparación sin distinguir mayúsculas/minúsculas).`,
      );
      return;
    }

    let normalizedStitchId = '';
    if (repoTypeDraft === 'WEB') {
      const stitchResult = normalizeStitchProjectId(repoStitchDraft);
      if (stitchResult.error) {
        setRepoStitchDraftError(stitchResult.error);
        return;
      }
      normalizedStitchId = stitchResult.value ?? '';
    }

    setRepositories((prev) => [
      ...prev,
      {
        name: trimmedName,
        repo_type: repoTypeDraft,
        repo_path: trimmedPath,
        stitch_project_id: normalizedStitchId,
      },
    ]);
    setRepoNameDraft('');
    setRepoPathDraft('');
    setRepoStitchDraft('');
    setRepoStitchDraftError(null);
    setRepoTypeDraft('SERVICE');
    clearFieldError('repositories');
  };

  const handleRemoveRepository = (nameToRemove: string) => {
    setRepositories((prev) => prev.filter((repo) => repo.name !== nameToRemove));
  };

  const advanceToStep = (target: WizardStep) => {
    setCurrentStep(target);
    setMaxVisitedStep((prev) => (target > prev ? target : prev));
  };

  const handleNext = () => {
    if (bootstrapResult || isSubmitting) return;
    if (currentStep === 1 && validateStep1()) {
      advanceToStep(2);
    } else if (currentStep === 2 && validateStep2()) {
      advanceToStep(3);
    } else if (currentStep === 3 && validateStep3()) {
      advanceToStep(4);
    }
  };

  const handlePrevious = () => {
    if (bootstrapResult || isSubmitting || currentStep === 1) return;
    setBannerError(null);
    setCurrentStep((prev) => (prev - 1) as WizardStep);
  };

  const handleStepPillClick = (target: WizardStep) => {
    if (bootstrapResult || isSubmitting || target === currentStep) return;
    if (target < currentStep) {
      setBannerError(null);
      setCurrentStep(target);
      return;
    }
    // Moving forward requires passing validations up to target - 1
    if (currentStep === 1 && !validateStep1()) return;
    if ((currentStep <= 2 && target >= 3) && !validateStep2()) return;
    if ((currentStep <= 3 && target >= 4) && !validateStep3()) return;
    advanceToStep(target);
  };

  const handleSubmitBootstrap = async () => {
    if (!isSystemAdmin || submitLockRef.current || isSubmitting || bootstrapResult) return;
    if (!validateStep1()) {
      setCurrentStep(1);
      return;
    }
    if (!validateStep2()) {
      setCurrentStep(2);
      return;
    }
    if (!validateStep3()) {
      setCurrentStep(3);
      return;
    }

    const stitchValidation = validateStitchProjectUrl(stitchProjectUrl);
    const trimmedOrg = githubOrg.trim();
    const trimmedTelegram = telegramChatId.trim();

    const payload: ProjectBootstrapRequest = {
      key: normalizedKey,
      name: name.trim(),
      description: description.trim() || null,
      workspace_path: workspacePath.trim() || null,
      stitch_project_url: stitchValidation.value,
      repositories: repositories.map((repo) => {
        const normalizedStitch = repo.stitch_project_id
          ? normalizeStitchProjectId(repo.stitch_project_id).value
          : null;
        return {
          name: repo.name,
          repo_type: repo.repo_type,
          repo_path: repo.repo_path || null,
          ...(normalizedStitch ? { stitch_project_id: normalizedStitch } : {}),
          specs_count: 0,
          specs_inventory: [],
        };
      }),
      settings: {
        github_org: trimmedOrg || null,
        telegram_chat_id: trimmedTelegram || null,
        constitution_template: selectedTemplateId || null,
        min_openspec_coverage_pct: Number(coveragePct),
        block_merge_on_open_questions: blockMergeOnOpenQuestions,
      },
      trigger_watcher_sync: true,
    };

    submitLockRef.current = true;
    setIsSubmitting(true);
    setBannerError(null);

    try {
      const response = await projectsService.bootstrapProject(payload);
      setBootstrapResult(response);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['projects_summary'] }),
      ]);
    } catch (error) {
      setBannerError(sanitizeBootstrapError(error, normalizedKey));
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentStep < 4) {
      handleNext();
      return;
    }
    void handleSubmitBootstrap();
  };

  if (!isSystemAdmin) {
    return (
      <div data-container="wizard-view" className="max-w-2xl mx-auto space-y-6 py-4">
        <div data-container="wizard-header" className="space-y-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-indigo-700 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Volver al Dashboard de Proyectos</span>
          </Link>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Nuevo Proyecto</h1>
        </div>
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 p-6 flex items-start gap-3 text-amber-900"
        >
          <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-semibold">Acceso restringido</h2>
              <p className="text-sm text-amber-800 mt-1">
                Solo los usuarios con privilegios de Administrador del Sistema pueden registrar nuevos
                proyectos mediante el asistente de alta.
              </p>
            </div>
            <Link to="/">
              <Button type="button" variant="outline" size="sm" className="bg-white">
                Volver al Dashboard
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const parsedCoverageDisplay =
    coveragePct.trim() === '' || Number.isNaN(Number(coveragePct)) ? '0' : coveragePct;
  const watcherMeta = bootstrapResult ? getWatcherSyncMeta(bootstrapResult.watcher_sync.status) : null;
  const settingsGuideKey = normalizedKey || ':projectKey';

  return (
    <div data-container="wizard-view" className="max-w-4xl mx-auto flex flex-col gap-6 pb-8">
      {/* Header */}
      <div data-container="wizard-header" className="flex flex-col gap-4">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-indigo-700 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Volver al Dashboard de Proyectos</span>
          </Link>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-mono text-[11px] font-semibold border border-indigo-200/80 mb-2">
              ASISTENTE DE ALTA
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Nuevo Proyecto
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Configura la identidad del proyecto, vincula sus repositorios GitHub y define las políticas OpenSpec.
            </p>
          </div>
          <div
            id="wizard-step-counter"
            className="font-mono text-xs font-medium text-slate-600 bg-white border border-slate-200 px-3 py-1.5 rounded-full shadow-sm"
          >
            Paso {currentStep} de 4
          </div>
        </div>
      </div>

      {/* Stepper Bar */}
      <nav
        data-container="wizard-stepper"
        aria-label="Pasos del asistente"
        className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm"
      >
        <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STEP_DEFINITIONS.map((item) => {
            const isActive = currentStep === item.step;
            const isCompleted = bootstrapResult ? true : item.step < currentStep;
            const isClickable = !bootstrapResult && !isSubmitting && item.step <= maxVisitedStep + 1;
            return (
              <li key={item.step}>
                <button
                  type="button"
                  data-step-target={item.step}
                  aria-current={isActive ? 'step' : undefined}
                  disabled={!isClickable}
                  onClick={() => handleStepPillClick(item.step)}
                  className={`w-full px-3 py-2.5 rounded-lg flex items-center gap-2.5 text-left transition-colors text-xs font-semibold ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                      : isCompleted
                        ? 'text-emerald-700 hover:bg-emerald-50 border border-transparent'
                        : 'text-slate-500 hover:bg-slate-50 border border-transparent disabled:opacity-60 disabled:cursor-not-allowed'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full font-mono text-[11px] flex items-center justify-center shrink-0 ${
                      isActive
                        ? 'bg-indigo-600 text-white'
                        : isCompleted
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {isCompleted && !isActive ? (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      item.step
                    )}
                  </span>
                  <span>{item.label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Error Banner */}
      {bannerError && (
        <div
          data-container="wizard-error-banner"
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{bannerError}</span>
        </div>
      )}

      {/* Wizard Card */}
      <form onSubmit={handleFormSubmit} noValidate>
        <section className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          {/* STEP 1: Identidad y Workspace */}
          {currentStep === 1 && (
            <div data-container="wizard-step-identity" className="p-6 sm:p-8 flex flex-col gap-6">
              <div className="border-b border-slate-100 pb-4">
                <h2 className="text-lg font-semibold text-slate-900">1. Identidad y Workspace</h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  Define el nombre visible, el prefijo único para historias/changes y la ruta en el servidor CORE MANAGER.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                <div className="sm:col-span-2 space-y-1.5">
                  <label htmlFor="proj-name" className="block text-xs font-semibold text-slate-700">
                    Nombre del Proyecto
                  </label>
                  <Input
                    id="proj-name"
                    name="name"
                    type="text"
                    maxLength={PROJECT_NAME_MAX_LENGTH}
                    value={name}
                    placeholder="Ej: Plataforma Billing Core"
                    onChange={(e) => {
                      clearFieldError('name');
                      setName(e.target.value);
                    }}
                  />
                  {fieldErrors.name && (
                    <p role="alert" className="text-xs font-medium text-red-700">
                      {fieldErrors.name}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="proj-code" className="block text-xs font-semibold text-slate-700">
                    Prefijo (Clave)
                  </label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="proj-code"
                      name="key"
                      type="text"
                      maxLength={10}
                      value={key}
                      placeholder="Ej: PBC"
                      className="font-mono uppercase"
                      onChange={(e) => {
                        clearFieldError('key');
                        setKey(e.target.value.toUpperCase());
                      }}
                    />
                    <span
                      id="proj-code-preview"
                      className="px-2.5 py-2 rounded-md bg-indigo-50 text-indigo-700 font-mono text-xs font-bold border border-indigo-200 shrink-0 min-w-[3rem] text-center"
                    >
                      {normalizedKey || 'KEY'}
                    </span>
                  </div>
                  {fieldErrors.key && (
                    <p role="alert" className="text-xs font-medium text-red-700">
                      {fieldErrors.key}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="proj-path" className="block text-xs font-semibold text-slate-700">
                  Ruta de Workspace <span className="text-slate-400 font-normal">(opcional)</span>
                </label>
                <Input
                  id="proj-path"
                  name="workspace_path"
                  type="text"
                  maxLength={WORKSPACE_PATH_MAX_LENGTH}
                  value={workspacePath}
                  placeholder="/workspace/billing-core"
                  className="font-mono text-xs"
                  onChange={(e) => {
                    clearFieldError('workspace_path');
                    setWorkspacePath(e.target.value);
                  }}
                />
                {fieldErrors.workspace_path ? (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {fieldErrors.workspace_path}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Directorio raíz donde el agente y npf-watcher sincronizarán especificaciones y artefactos.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="proj-stitch" className="block text-xs font-semibold text-slate-700">
                  URL de proyecto Stitch <span className="text-slate-400 font-normal">(opcional)</span>
                </label>
                <Input
                  id="proj-stitch"
                  name="stitch_project_url"
                  type="url"
                  maxLength={STITCH_PROJECT_URL_MAX_LENGTH}
                  value={stitchProjectUrl}
                  placeholder="https://stitch.withgoogle.com/projects/..."
                  className="font-mono text-xs"
                  onChange={(e) => {
                    clearFieldError('stitch_project_url');
                    setStitchProjectUrl(e.target.value);
                  }}
                />
                {fieldErrors.stitch_project_url ? (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {fieldErrors.stitch_project_url}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    URL http:// o https:// del proyecto canónico en Google Stitch (máx. 500 caracteres, sin espacios ni credenciales).
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="proj-telegram" className="block text-xs font-semibold text-slate-700">
                  Canal de Telegram <span className="text-slate-400 font-normal">(opcional)</span>
                </label>
                <Input
                  id="proj-telegram"
                  name="telegram_chat_id"
                  type="text"
                  maxLength={TELEGRAM_CHAT_ID_MAX_LENGTH}
                  value={telegramChatId}
                  placeholder="@canal_proyecto o -100..."
                  className="font-mono text-xs"
                  onChange={(e) => {
                    clearFieldError('telegram_chat_id');
                    setTelegramChatId(e.target.value);
                  }}
                />
                {fieldErrors.telegram_chat_id ? (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {fieldErrors.telegram_chat_id}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Canal exclusivo donde el bot informará cuando surjan validaciones humanas o preguntas bloqueantes.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="proj-desc" className="block text-xs font-semibold text-slate-700">
                  Descripción operativa <span className="text-slate-400 font-normal">(opcional)</span>
                </label>
                <Textarea
                  id="proj-desc"
                  name="description"
                  rows={3}
                  value={description}
                  placeholder="Describe brevemente el objetivo del proyecto y sus servicios principales..."
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
            </div>
          )}

          {/* STEP 2: Repositorios GitHub */}
          {currentStep === 2 && (
            <div data-container="wizard-step-repositories" className="p-6 sm:p-8 flex flex-col gap-6">
              <div className="border-b border-slate-100 pb-4">
                <h2 className="text-lg font-semibold text-slate-900">2. Repositorios GitHub</h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  Registra los repositorios iniciales que formarán parte del mapa de cambios del proyecto.
                </p>
              </div>

              {/* Pre-bootstrap local validation notice (b073dac5-f16d-4cec-adc4-3272ac68fd55) */}
              <div
                role="note"
                className="flex items-start gap-2.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs text-indigo-900"
              >
                <Info className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-semibold">Validación local previa al alta</p>
                  <p className="text-indigo-800">
                    En este paso únicamente se valida el formato local y la ausencia de duplicados antes de crear
                    el proyecto. Cada repositorio se registra con estado{' '}
                    <span className="font-semibold">Pendiente de verificación</span>. Tras completar el alta,
                    configura el Personal Access Token (GitHub PAT) y verifica cada repositorio desde{' '}
                    <span className="font-mono font-semibold">/projects/{settingsGuideKey}/settings</span>.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="proj-gh-org" className="block text-xs font-semibold text-slate-700">
                  Organización de GitHub <span className="text-slate-400 font-normal">(opcional)</span>
                </label>
                <Input
                  id="proj-gh-org"
                  name="github_org"
                  type="text"
                  maxLength={GITHUB_ORG_MAX_LENGTH}
                  value={githubOrg}
                  placeholder="ej. opendata (dejar vacío para cuenta personal)"
                  className="font-mono text-xs"
                  onChange={(e) => {
                    clearFieldError('github_org');
                    setGithubOrg(e.target.value);
                  }}
                />
                {fieldErrors.github_org ? (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {fieldErrors.github_org}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Opcional si trabajas con repositorios de tu cuenta personal.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-5 space-y-1">
                    <label
                      htmlFor="new-repo-input"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Repositorio
                    </label>
                    <Input
                      id="new-repo-input"
                      type="text"
                      maxLength={REPO_NAME_MAX_LENGTH}
                      value={repoNameDraft}
                      placeholder="org/nombre-repo o nombre-repo"
                      className="font-mono text-xs"
                      onChange={(e) => {
                        setRepoDraftError(null);
                        setRepoNameDraft(e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddRepository();
                        }
                      }}
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label
                      htmlFor="new-repo-type"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Tipo
                    </label>
                    <select
                      id="new-repo-type"
                      aria-label="Tipo de repositorio"
                      value={repoTypeDraft}
                      onChange={(e) => {
                        const nextType = e.target.value as RepoType;
                        setRepoTypeDraft(nextType);
                        if (nextType !== 'WEB') {
                          setRepoStitchDraft('');
                          setRepoStitchDraftError(null);
                        }
                      }}
                      className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-mono shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      {REPO_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3 space-y-1">
                    <label
                      htmlFor="new-repo-path"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Ruta local <span className="text-slate-400 font-normal">(opc.)</span>
                    </label>
                    <Input
                      id="new-repo-path"
                      type="text"
                      maxLength={REPO_PATH_MAX_LENGTH}
                      value={repoPathDraft}
                      placeholder="subcarpeta o ruta"
                      className="font-mono text-xs"
                      onChange={(e) => {
                        setRepoDraftError(null);
                        setRepoPathDraft(e.target.value);
                      }}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <Button
                      id="add-repo-btn"
                      type="button"
                      variant="outline"
                      onClick={handleAddRepository}
                      disabled={
                        repoTypeDraft === 'WEB' &&
                        Boolean(repoStitchDraft.trim() && repoStitchDraftValidation.error)
                      }
                      className="w-full h-9 gap-1.5 text-xs"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Agregar</span>
                    </Button>
                  </div>
                </div>

                {repoTypeDraft === 'WEB' && (
                  <div className="rounded-lg border border-indigo-100 bg-indigo-50/40 p-3 space-y-1.5">
                    <label
                      htmlFor="new-repo-stitch-id"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Stitch Project ID{' '}
                      <span className="text-slate-500 font-normal">(opcional · WEB/UI)</span>
                    </label>
                    <Input
                      id="new-repo-stitch-id"
                      type="text"
                      maxLength={STITCH_PROJECT_URL_MAX_LENGTH}
                      value={repoStitchDraft}
                      placeholder="Ej. 3433082274676256234, projects/<id> o https://stitch.withgoogle.com/projects/..."
                      className="font-mono text-xs bg-white"
                      onChange={(e) => {
                        setRepoStitchDraftError(null);
                        setRepoStitchDraft(e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddRepository();
                        }
                      }}
                    />
                    {repoStitchDraftError || (repoStitchDraft.trim() && repoStitchDraftValidation.error) ? (
                      <p
                        id="new-repo-stitch-error"
                        role="alert"
                        className="text-xs font-medium text-red-700"
                      >
                        {repoStitchDraftError ?? repoStitchDraftValidation.error}
                      </p>
                    ) : repoStitchDraftValidation.value && repoStitchDraftValidation.url ? (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-indigo-700">
                        <Link2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Vista previa:</span>
                        <a
                          href={repoStitchDraftValidation.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 underline hover:text-indigo-900 break-all"
                        >
                          <span>{repoStitchDraftValidation.url}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                        </a>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500">
                        Puedes pegar el ID directo, <span className="font-mono">projects/&lt;id&gt;</span> o la URL canónica HTTPS de Stitch.
                      </p>
                    )}
                  </div>
                )}

                {repoDraftError && (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {repoDraftError}
                  </p>
                )}
                {fieldErrors.repositories && (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {fieldErrors.repositories}
                  </p>
                )}
              </div>

              <div
                id="repo-list"
                className="border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden bg-slate-50/40"
              >
                {repositories.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Aún no has agregado repositorios. Puedes continuar con 0 repositorios y
                    registrarlos más tarde desde el proyecto.
                  </div>
                ) : (
                  repositories.map((repo) => {
                    const stitchNorm = repo.stitch_project_id
                      ? normalizeStitchProjectId(repo.stitch_project_id)
                      : null;
                    const stitchUrl =
                      stitchNorm && stitchNorm.error === null ? stitchNorm.url : null;

                    return (
                      <div
                        key={repo.name.toLowerCase()}
                        className="p-4 flex flex-wrap items-center justify-between gap-3 bg-white"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                            <GitBranch className="w-4 h-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <div className="font-mono text-sm font-medium text-slate-900 truncate">
                              {repo.name}
                            </div>
                            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                              <span className="font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                                {repo.repo_type}
                              </span>
                              {repo.stitch_project_id && stitchUrl ? (
                                <>
                                  <span
                                    className="font-mono px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold"
                                    title={repo.stitch_project_id}
                                  >
                                    Stitch {formatShortStitchId(repo.stitch_project_id)}
                                  </span>
                                  <a
                                    href={stitchUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={`Abrir ${repo.name} en Stitch`}
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 hover:underline"
                                  >
                                    <span>Abrir en Stitch</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                                  </a>
                                </>
                              ) : (
                                <span className="font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px]">
                                  Sin Stitch
                                </span>
                              )}
                              {repo.repo_path && (
                                <span className="font-mono text-[11px] truncate">
                                  {repo.repo_path}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Badge variant="warning" className="gap-1 font-medium text-[11px]">
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            <span>Pendiente de verificación</span>
                          </Badge>
                          <button
                            type="button"
                            aria-label={`Eliminar repositorio ${repo.name}`}
                            onClick={() => handleRemoveRepository(repo.name)}
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* STEP 3: Reglas OpenSpec & Constitución */}
          {currentStep === 3 && (
            <div data-container="wizard-step-openspec" className="p-6 sm:p-8 flex flex-col gap-6">
              <div className="border-b border-slate-100 pb-4">
                <h2 className="text-lg font-semibold text-slate-900">
                  3. Reglas OpenSpec &amp; Constitución
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  Establece la plantilla arquitectónica inicial y los umbrales de validación automática.
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="block text-xs font-semibold text-slate-700">
                    Plantilla de Constitución
                  </span>
                  {selectedTemplateId && (
                    <button
                      type="button"
                      onClick={handleClearTemplate}
                      className="text-xs text-slate-500 hover:text-slate-800 underline"
                    >
                      Continuar sin plantilla base
                    </button>
                  )}
                </div>

                {templatesQuery.isLoading ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 flex items-center justify-center gap-2 text-sm text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Cargando plantillas de Constitución...</span>
                  </div>
                ) : templatesQuery.isError ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-900"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle
                        className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>
                        No se pudieron cargar las plantillas de Constitución desde el servidor.
                        Puedes reintentar o continuar sin plantilla base.
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void templatesQuery.refetch()}
                      className="bg-white border-amber-300 text-amber-900 hover:bg-amber-100 gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reintentar</span>
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="radiogroup" aria-label="Plantilla de Constitución">
                    {templates.map((tpl) => {
                      const isSelected = selectedTemplateId === tpl.id;
                      return (
                        <label
                          key={tpl.id}
                          className={`cursor-pointer rounded-xl p-4 flex flex-col gap-2 transition-colors ${
                            isSelected
                              ? 'border-2 border-indigo-600 bg-indigo-50/50'
                              : 'border border-slate-200 bg-white hover:border-indigo-300'
                          }`}
                        >
                          <input
                            type="radio"
                            name="constitution_template"
                            value={tpl.id}
                            checked={isSelected}
                            onChange={() => handleSelectTemplate(tpl)}
                            className="sr-only"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span
                              className={`text-sm font-semibold ${
                                isSelected ? 'text-indigo-800' : 'text-slate-900'
                              }`}
                            >
                              {tpl.name}
                            </span>
                            {tpl.is_default && (
                              <Badge variant="outline" className="bg-indigo-100 text-indigo-700 border-indigo-200 text-[10px]">
                                Recomendada
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 leading-relaxed flex-1">
                            {tpl.description}
                          </p>
                          <div className="flex flex-wrap gap-1 pt-1">
                            {tpl.recommended_repo_types.map((repoType) => (
                              <span
                                key={repoType}
                                className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600"
                              >
                                {repoType}
                              </span>
                            ))}
                          </div>
                          <span className="font-mono text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                            Cobertura base: {tpl.default_policies.min_openspec_coverage_pct}%
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {selectedTemplate && selectedTemplate.default_rules.length > 0 && (
                  <details className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700">
                    <summary className="cursor-pointer font-semibold text-slate-800">
                      Ver reglas recomendadas de {selectedTemplate.name} ({selectedTemplate.default_rules.length})
                    </summary>
                    <ul className="mt-2.5 space-y-1.5 pl-4 list-disc text-slate-600">
                      {selectedTemplate.default_rules.map((rule) => (
                        <li key={rule.id}>
                          <span className="font-mono font-semibold text-slate-800">[{rule.id}]</span>{' '}
                          <span className="font-medium text-slate-800">{rule.title}:</span>{' '}
                          {rule.description}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <label
                      htmlFor="coverage-range"
                      className="block text-xs font-semibold text-slate-800"
                    >
                      Cobertura mínima OpenSpec
                    </label>
                    <p className="text-xs text-slate-500">
                      Porcentaje requerido para aprobar un change (0–100%).
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      id="coverage-input"
                      name="min_openspec_coverage_pct"
                      type="number"
                      aria-label="Porcentaje de cobertura mínima OpenSpec"
                      min={0}
                      max={100}
                      step="any"
                      value={coveragePct}
                      onChange={(e) => {
                        clearFieldError('coverage');
                        setCoveragePct(e.target.value);
                      }}
                      className="w-20 text-right font-mono text-xs bg-white"
                    />
                    <span
                      id="coverage-val"
                      className="px-3 py-1.5 rounded-md bg-white border border-slate-200 font-mono text-xs font-semibold text-indigo-700"
                    >
                      {parsedCoverageDisplay}%
                    </span>
                  </div>
                </div>
                <input
                  id="coverage-range"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={
                    Number.isFinite(Number(coveragePct))
                      ? Math.max(0, Math.min(100, Number(coveragePct)))
                      : 0
                  }
                  onChange={(e) => {
                    clearFieldError('coverage');
                    setCoveragePct(e.target.value);
                  }}
                  className="w-full accent-indigo-600"
                />
                {fieldErrors.coverage && (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {fieldErrors.coverage}
                  </p>
                )}
              </div>

              <label
                htmlFor="block-merge-open-questions"
                className="flex items-center justify-between gap-4 p-4 rounded-xl border border-slate-200 bg-white cursor-pointer"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900">
                    Bloquear merge con preguntas abiertas
                  </div>
                  <div className="text-xs text-slate-500">
                    Impide fusionar Pull Requests mientras existan dudas bloqueantes en la bandeja.
                  </div>
                </div>
                <input
                  id="block-merge-open-questions"
                  name="block_merge_on_open_questions"
                  type="checkbox"
                  checked={blockMergeOnOpenQuestions}
                  onChange={(e) => setBlockMergeOnOpenQuestions(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
                />
              </label>
            </div>
          )}

          {/* STEP 4: Revisión y Confirmación */}
          {currentStep === 4 && (
            <div data-container="wizard-step-review" className="p-6 sm:p-8 flex flex-col gap-6">
              <div className="border-b border-slate-100 pb-4">
                <h2 className="text-lg font-semibold text-slate-900">
                  4. Revisión y Confirmación
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  Verifica los parámetros antes de inicializar el proyecto en CORE MANAGER.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col gap-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Proyecto
                  </span>
                  <div className="flex items-center gap-2">
                    <span
                      id="review-code"
                      className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono text-xs font-bold border border-indigo-200"
                    >
                      {normalizedKey}
                    </span>
                    <span id="review-name" className="text-base font-semibold text-slate-900">
                      {name.trim()}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">
                    Workspace:{' '}
                    <span id="review-path" className="font-mono text-slate-800">
                      {workspacePath.trim() || 'Sin configurar'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 truncate">
                    Stitch:{' '}
                    <span id="review-stitch" className="font-mono text-indigo-700">
                      {validateStitchProjectUrl(stitchProjectUrl).value || 'Sin configurar'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 truncate">
                    Telegram:{' '}
                    <span id="review-telegram" className="font-mono text-slate-800">
                      {telegramChatId.trim() || 'Sin configurar'}
                    </span>
                  </div>
                  {description.trim() && (
                    <p className="text-xs text-slate-600 border-t border-slate-200 pt-2">
                      {description.trim()}
                    </p>
                  )}
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col gap-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Repositorios &amp; Reglas
                  </span>
                  <div className="text-sm text-slate-800">
                    <span id="review-repo-count" className="font-mono font-semibold text-indigo-700">
                      {repositories.length}
                    </span>{' '}
                    {repositories.length === 1
                      ? 'repositorio pendiente de verificación'
                      : 'repositorios pendientes de verificación'}
                  </div>
                  {repositories.length > 0 && (
                    <ul className="space-y-1.5 text-xs font-mono text-slate-700 max-h-36 overflow-y-auto">
                      {repositories.map((repo) => {
                        const stitchNorm = repo.stitch_project_id
                          ? normalizeStitchProjectId(repo.stitch_project_id)
                          : null;
                        const stitchUrl =
                          stitchNorm && stitchNorm.error === null ? stitchNorm.url : null;
                        return (
                          <li key={repo.name.toLowerCase()} className="space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate">{repo.name}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 shrink-0">
                                {repo.repo_type}
                              </span>
                            </div>
                            {stitchUrl && (
                              <a
                                href={stitchUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Vista previa Stitch de ${repo.name}`}
                                className="inline-flex items-center gap-1 text-[11px] text-indigo-700 hover:underline break-all"
                              >
                                <Link2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>{stitchUrl}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                              </a>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <div className="text-xs text-slate-600">
                    Org. GitHub:{' '}
                    <span id="review-gh-org" className="font-mono text-slate-800">
                      {githubOrg.trim() || 'Cuenta personal (opcional)'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" aria-hidden="true" />
                    <span>
                      Plantilla:{' '}
                      <span className="font-semibold text-slate-800">
                        {selectedTemplate?.name || 'Sin plantilla base'}
                      </span>
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">
                    Cobertura mínima:{' '}
                    <span id="review-coverage" className="font-mono font-semibold text-slate-800">
                      {parsedCoverageDisplay}%
                    </span>{' '}
                    · {blockMergeOnOpenQuestions ? 'Bloqueo activo' : 'Bloqueo desactivado'}
                  </div>
                </div>
              </div>

              {bootstrapResult && watcherMeta && (
                <div
                  data-container="wizard-success-banner"
                  role={watcherMeta.kind === 'warning' ? 'alert' : 'status'}
                  className={`rounded-xl border p-4 sm:p-5 flex flex-col gap-4 ${watcherMeta.containerClass}`}
                >
                  <div className="flex items-start gap-3">
                    {watcherMeta.kind === 'warning' ? (
                      <AlertTriangle
                        className={`w-5 h-5 shrink-0 mt-0.5 ${watcherMeta.iconClass}`}
                        aria-hidden="true"
                      />
                    ) : (
                      <CheckCircle2
                        className={`w-5 h-5 shrink-0 mt-0.5 ${watcherMeta.iconClass}`}
                        aria-hidden="true"
                      />
                    )}
                    <div className="space-y-1 min-w-0">
                      <div className={`text-sm font-semibold ${watcherMeta.titleClass}`}>
                        {watcherMeta.title}
                      </div>
                      <div className={`text-xs ${watcherMeta.textClass}`}>
                        Estado <span className="font-mono font-semibold">{bootstrapResult.watcher_sync.status}</span>
                        {bootstrapResult.watcher_sync.message
                          ? `: ${bootstrapResult.watcher_sync.message}`
                          : ''}
                      </div>
                      <p className={`text-xs pt-1 ${watcherMeta.textClass}`}>
                        Siguiente paso recomendado: configura el Personal Access Token (GitHub PAT) y verifica
                        tus repositorios desde la configuración del proyecto.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link to={`/projects/${bootstrapResult.project.key}`}>
                      <Button type="button" variant="primary" size="sm" className="gap-1.5">
                        <span>Abrir Cockpit</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Button>
                    </Link>
                    <Link to={`/projects/${bootstrapResult.project.key}/settings`}>
                      <Button type="button" variant="outline" size="sm" className="bg-white gap-1.5">
                        <span>Configurar PAT y verificar repositorios</span>
                      </Button>
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Footer Controls */}
          <div
            data-container="wizard-footer"
            className="px-6 sm:px-8 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              {currentStep > 1 && !bootstrapResult && (
                <Button
                  id="wizard-prev-btn"
                  type="button"
                  variant="outline"
                  onClick={handlePrevious}
                  disabled={isSubmitting}
                  className="bg-white gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Anterior</span>
                </Button>
              )}
            </div>

            <div className="flex items-center gap-3">
              <Link
                to="/"
                className="px-3.5 py-2 rounded-md text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
              >
                {bootstrapResult ? 'Volver al Dashboard' : 'Cancelar'}
              </Link>

              {!bootstrapResult && currentStep < 4 && (
                <Button id="wizard-next-btn" type="submit" variant="primary" className="gap-1.5">
                  <span>Siguiente</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Button>
              )}

              {!bootstrapResult && currentStep === 4 && (
                <Button
                  id="wizard-submit-btn"
                  type="submit"
                  variant="primary"
                  disabled={isSubmitting}
                  className="gap-1.5"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Rocket className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{isSubmitting ? 'Creando...' : 'Crear Proyecto'}</span>
                </Button>
              )}
            </div>
          </div>
        </section>
      </form>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { Dialog } from '../../components/ui/dialog';
import { Button } from '../../components/ui/button';
import { Input, Textarea } from '../../components/ui/input';
import {
  ConstitutionAmendmentCreateRequest,
  ConstitutionAmendmentResponse,
} from '../../types';
import {
  mapConstitutionAmendmentError,
  parseTargetPrinciplesInput,
  validateAmendmentSlug,
} from './constitutionFormatters';

interface ProposeAmendmentDialogProps {
  open: boolean;
  onClose: () => void;
  projectKey: string;
  repositoryName?: string | null;
  sections: string[];
  onSubmit: (payload: ConstitutionAmendmentCreateRequest) => Promise<ConstitutionAmendmentResponse>;
  onSuccess: (result: ConstitutionAmendmentResponse) => void;
}

export const ProposeAmendmentDialog: React.FC<ProposeAmendmentDialogProps> = ({
  open,
  onClose,
  projectKey,
  repositoryName,
  sections,
  onSubmit,
  onSuccess,
}) => {
  const [title, setTitle] = useState('');
  const [rationale, setRationale] = useState('');
  const [proposedChange, setProposedChange] = useState('');
  const [changeSlug, setChangeSlug] = useState('');
  const [targetSection, setTargetSection] = useState('');
  const [targetPrinciplesRaw, setTargetPrinciplesRaw] = useState('');
  const [storyRef, setStoryRef] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showRepositoriesLink, setShowRepositoriesLink] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const resetForm = () => {
    setTitle('');
    setRationale('');
    setProposedChange('');
    setChangeSlug('');
    setTargetSection('');
    setTargetPrinciplesRaw('');
    setStoryRef('');
    setError(null);
    setShowRepositoriesLink(false);
    setSubmitting(false);
  };

  useEffect(() => {
    if (!open) {
      resetForm();
    }
  }, [open]);

  const handleClose = () => {
    if (submitting) return;
    resetForm();
    onClose();
  };

  const clearError = () => {
    if (error) {
      setError(null);
      setShowRepositoriesLink(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    clearError();

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 3 || trimmedTitle.length > 150) {
      setError('El título debe tener entre 3 y 150 caracteres.');
      return;
    }

    const trimmedRationale = rationale.trim();
    if (trimmedRationale.length < 5 || trimmedRationale.length > 4000) {
      setError('La justificación debe tener entre 5 y 4000 caracteres.');
      return;
    }

    const trimmedChange = proposedChange.trim();
    if (trimmedChange.length < 5 || trimmedChange.length > 8000) {
      setError('El cambio propuesto debe tener entre 5 y 8000 caracteres.');
      return;
    }

    const trimmedSlug = changeSlug.trim();
    const slugError = validateAmendmentSlug(trimmedSlug);
    if (slugError) {
      setError(slugError);
      return;
    }

    const trimmedSection = targetSection.trim();
    if (trimmedSection.length > 180) {
      setError('La sección objetivo no puede superar los 180 caracteres.');
      return;
    }

    const { codes: targetPrinciples, invalid } = parseTargetPrinciplesInput(targetPrinciplesRaw);
    if (invalid.length > 0) {
      setError(
        `Códigos de principio inválidos: ${invalid.join(', ')}. Usa códigos como D1, A4, S1 o Q3.`,
      );
      return;
    }

    const trimmedStoryRef = storyRef.trim();

    const payload: ConstitutionAmendmentCreateRequest = {
      title: trimmedTitle,
      rationale: trimmedRationale,
      proposed_change: trimmedChange,
    };
    if (trimmedSlug) {
      payload.change_slug = trimmedSlug;
    }
    if (trimmedSection) {
      payload.target_section = trimmedSection;
    }
    if (targetPrinciples.length > 0) {
      payload.target_principles = targetPrinciples;
    }
    if (trimmedStoryRef) {
      payload.story_ref = trimmedStoryRef;
    }

    setSubmitting(true);
    try {
      const result = await onSubmit(payload);
      resetForm();
      onSuccess(result);
      onClose();
    } catch (err) {
      const mapped = mapConstitutionAmendmentError(err);
      setError(mapped.message);
      setShowRepositoriesLink(mapped.showRepositoriesLink);
    } finally {
      setSubmitting(false);
    }
  };

  const encodedProjectKey = encodeURIComponent(projectKey);

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="Proponer enmienda constitucional"
      containerName="propose-amendment-dialog"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="max-h-[70vh] overflow-y-auto pr-1 space-y-3.5">
          <p className="text-xs text-slate-600 leading-relaxed">
            Crea un borrador de <span className="font-mono font-semibold text-slate-800">Change</span>{' '}
            (<span className="font-mono">PENDING / NOT_CREATED</span>) en{' '}
            <span className="font-mono font-semibold text-indigo-700">
              {repositoryName || 'el repositorio de Constitución'}
            </span>
            . No modifica <span className="font-mono">CONSTITUTION.md</span> directamente: deberás
            materializarlo localmente con OpenSpec CLI y sincronizar vía{' '}
            <span className="font-mono">npf-watcher</span>.
          </p>

          <div>
            <label
              htmlFor="amendment-title"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Título de la enmienda *
            </label>
            <Input
              id="amendment-title"
              name="title"
              maxLength={150}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                clearError();
              }}
              disabled={submitting}
              placeholder="Ej. Aclarar política de retención de auditoría"
            />
          </div>

          <div>
            <label
              htmlFor="amendment-rationale"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Justificación *
            </label>
            <Textarea
              id="amendment-rationale"
              name="rationale"
              rows={3}
              maxLength={4000}
              value={rationale}
              onChange={(e) => {
                setRationale(e.target.value);
                clearError();
              }}
              disabled={submitting}
              placeholder="Explica el problema, contexto o riesgo que motiva esta enmienda..."
            />
          </div>

          <div>
            <label
              htmlFor="amendment-proposed-change"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Cambio propuesto *
            </label>
            <Textarea
              id="amendment-proposed-change"
              name="proposed_change"
              rows={4}
              maxLength={8000}
              value={proposedChange}
              onChange={(e) => {
                setProposedChange(e.target.value);
                clearError();
              }}
              disabled={submitting}
              placeholder="Describe el texto normativo o ajuste concreto que debería incorporarse..."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="amendment-change-slug"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Slug del Change (opcional)
              </label>
              <Input
                id="amendment-change-slug"
                name="change_slug"
                maxLength={120}
                value={changeSlug}
                onChange={(e) => {
                  setChangeSlug(e.target.value);
                  clearError();
                }}
                disabled={submitting}
                placeholder="amend-audit-retention"
                className="font-mono text-xs"
              />
            </div>

            <div>
              <label
                htmlFor="amendment-story-ref"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Historia vinculada (opcional)
              </label>
              <Input
                id="amendment-story-ref"
                name="story_ref"
                value={storyRef}
                onChange={(e) => {
                  setStoryRef(e.target.value);
                  clearError();
                }}
                disabled={submitting}
                placeholder={`${projectKey}-29`}
                className="font-mono text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="amendment-target-section"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Sección objetivo (opcional)
              </label>
              <Input
                id="amendment-target-section"
                name="target_section"
                list="constitution-sections-datalist"
                maxLength={180}
                value={targetSection}
                onChange={(e) => {
                  setTargetSection(e.target.value);
                  clearError();
                }}
                disabled={submitting}
                placeholder="Ej. 3. Principios de Seguridad y Operación"
              />
              {sections.length > 0 && (
                <datalist id="constitution-sections-datalist">
                  {sections.map((section) => (
                    <option key={section} value={section} />
                  ))}
                </datalist>
              )}
            </div>

            <div>
              <label
                htmlFor="amendment-target-principles"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Principios afectados (opcional)
              </label>
              <Input
                id="amendment-target-principles"
                name="target_principles"
                value={targetPrinciplesRaw}
                onChange={(e) => {
                  setTargetPrinciplesRaw(e.target.value);
                  clearError();
                }}
                disabled={submitting}
                placeholder="D3, A4, [S1]"
                className="font-mono text-xs"
              />
            </div>
          </div>

          {error && (
            <div
              data-container="propose-amendment-error"
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p>{error}</p>
                {showRepositoriesLink && (
                  <Link
                    to={`/projects/${encodedProjectKey}/repositories`}
                    onClick={handleClose}
                    className="inline-block font-semibold underline hover:text-red-900"
                  >
                    Ir al Mapa de Repositorios
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleClose}
            disabled={submitting}
          >
            Cancelar
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={submitting}>
            {submitting ? 'Creando borrador...' : 'Crear borrador de enmienda'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
};

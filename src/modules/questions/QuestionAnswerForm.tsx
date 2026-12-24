import React, { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Textarea } from '../../components/ui/input';
import { OpenQuestion } from '../../types';
import { AlertCircle, Lock, Sparkles } from 'lucide-react';

interface QuestionAnswerFormProps {
  question: OpenQuestion;
  onAnswer: (selectedOptions: string[], text: string) => Promise<void>;
  onDismiss: () => Promise<void>;
  canAnswer?: boolean;
  isArchived?: boolean;
  isProfileLoading?: boolean;
  disabledReason?: string | null;
  onActionStart?: () => void;
}

function getInitialSelectedIds(question: OpenQuestion): string[] {
  if (question.question_type === 'FREE_TEXT' || !Array.isArray(question.options)) {
    return [];
  }
  const recommended = question.options.filter((opt) => opt.is_recommended).map((opt) => opt.id);
  if (question.question_type === 'SINGLE_SELECT') {
    return recommended.slice(0, 1);
  }
  return recommended;
}

export const QuestionAnswerForm: React.FC<QuestionAnswerFormProps> = ({
  question,
  onAnswer,
  onDismiss,
  canAnswer = true,
  isArchived = false,
  isProfileLoading = false,
  disabledReason,
  onActionStart,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => getInitialSelectedIds(question));
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmingDismiss, setConfirmingDismiss] = useState(false);

  const hasOptions =
    question.question_type !== 'FREE_TEXT' &&
    Array.isArray(question.options) &&
    question.options.length > 0;
  const isSingleSelect = question.question_type === 'SINGLE_SELECT';

  const canMutate = !isProfileLoading && canAnswer && !isArchived;
  const controlsDisabled = submitting || !canMutate;

  const effectiveDisabledReason =
    disabledReason ??
    (isProfileLoading
      ? 'Verificando permisos para responder preguntas...'
      : isArchived
        ? 'Proyecto archivado en modo solo lectura. No se pueden responder ni descartar preguntas.'
        : !canAnswer
          ? !question.project_key
            ? 'Solo administradores del sistema pueden responder o descartar preguntas sin proyecto asociado.'
            : 'Se requiere rol ARCHITECT u OWNER (o administrador del sistema) para responder o descartar preguntas.'
          : null);

  const handleSelectOption = (optId: string) => {
    if (controlsDisabled) return;
    if (validationError) setValidationError(null);
    if (isSingleSelect) {
      setSelectedIds([optId]);
    } else {
      setSelectedIds((prev) =>
        prev.includes(optId) ? prev.filter((id) => id !== optId) : [...prev, optId],
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate || submitting) return;

    const trimmedComment = comment.trim();
    const isEmpty = hasOptions
      ? selectedIds.length === 0 && trimmedComment.length === 0
      : trimmedComment.length === 0;

    if (isEmpty) {
      setValidationError(
        hasOptions
          ? 'Selecciona al menos una opción o escribe una aclaración antes de enviar.'
          : 'Escribe una respuesta detallada antes de enviar.',
      );
      return;
    }

    setValidationError(null);
    setConfirmingDismiss(false);
    onActionStart?.();
    setSubmitting(true);
    try {
      await onAnswer(hasOptions ? selectedIds : [], trimmedComment);
    } catch {
      // Error presentation is handled by QuestionInteractiveCard; draft is preserved here.
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDismiss = async () => {
    if (!canMutate || submitting) return;
    setValidationError(null);
    onActionStart?.();
    setSubmitting(true);
    try {
      await onDismiss();
      setConfirmingDismiss(false);
    } catch {
      setConfirmingDismiss(false);
    } finally {
      setSubmitting(false);
    }
  };

  const textareaId = `question-comment-${question.id}`;

  return (
    <form data-container="question-answer-form" onSubmit={handleSubmit} className="space-y-4 pt-2">
      {!canMutate && effectiveDisabledReason && (
        <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-500" />
          <span>{effectiveDisabledReason}</span>
        </div>
      )}

      {hasOptions && (
        <fieldset className="space-y-2" disabled={controlsDisabled}>
          <legend className="sr-only">Opciones de respuesta</legend>
          {question.options.map((opt) => {
            const isSelected = selectedIds.includes(opt.id);
            const label = opt.label || opt.text || opt.id;
            const inputId = `question-${question.id}-opt-${opt.id}`;

            return (
              <label
                key={opt.id}
                htmlFor={inputId}
                className={`flex items-start justify-between gap-3 p-3 rounded-lg border transition ${
                  controlsDisabled ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'
                } ${
                  isSelected
                    ? 'border-indigo-600 bg-indigo-50/50 shadow-sm'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    id={inputId}
                    type={isSingleSelect ? 'radio' : 'checkbox'}
                    name={`question-${question.id}`}
                    value={opt.id}
                    checked={isSelected}
                    disabled={controlsDisabled}
                    onChange={() => handleSelectOption(opt.id)}
                    className="mt-1 h-4 w-4 border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <div className="text-sm font-medium text-slate-900">{label}</div>
                    {opt.description && (
                      <div className="text-xs text-slate-500 mt-0.5">{opt.description}</div>
                    )}
                  </div>
                </div>

                {opt.is_recommended && (
                  <span className="inline-flex shrink-0 items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[11px] font-semibold">
                    <Sparkles className="w-3 h-3 text-indigo-600" />
                    <span>Recomendado por Antigravity</span>
                  </span>
                )}
              </label>
            );
          })}
        </fieldset>
      )}

      <div>
        <label htmlFor={textareaId} className="block text-xs font-semibold text-slate-600 mb-1">
          {hasOptions
            ? 'Comentarios o matices adicionales (opcional)'
            : 'Respuesta detallada'}
        </label>
        <Textarea
          id={textareaId}
          placeholder="Escribe aquí notas adicionales o aclaraciones para Antigravity..."
          value={comment}
          disabled={controlsDisabled}
          onChange={(e) => {
            setComment(e.target.value);
            if (validationError) setValidationError(null);
          }}
          rows={3}
        />
      </div>

      {validationError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>{validationError}</span>
        </div>
      )}

      {confirmingDismiss && (
        <div
          data-container="question-dismiss-confirm"
          className="rounded-lg border border-amber-200 bg-amber-50/80 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="text-xs text-amber-950">
            ¿Confirmas descartar esta pregunta? Dejará de bloquear el flujo y quedará en solo lectura.
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={() => setConfirmingDismiss(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={controlsDisabled}
              onClick={handleConfirmDismiss}
            >
              {submitting ? 'Descartando...' : 'Confirmar descarte'}
            </Button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 pt-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-slate-600 hover:text-red-700 hover:bg-red-50 text-xs"
          onClick={() => setConfirmingDismiss(true)}
          disabled={controlsDisabled || confirmingDismiss}
        >
          Descartar
        </Button>
        <Button type="submit" variant="primary" size="sm" disabled={controlsDisabled}>
          {submitting ? 'Enviando...' : 'Enviar Respuesta'}
        </Button>
      </div>
    </form>
  );
};

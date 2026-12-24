import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { OpenQuestion } from '../../types';
import { Card, CardHeader, CardContent } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { SafeMarkdownContent } from '../openspec/SafeMarkdownContent';
import { QuestionAnswerForm } from './QuestionAnswerForm';
import {
  QUESTION_STATUS_META,
  formatQuestionTimestamp,
  getQuestionAnswerSourceMeta,
  getQuestionChangePath,
  getQuestionProjectPath,
  getQuestionRepositoryPath,
  getQuestionStoryPath,
  mapQuestionActionError,
  resolveSelectedOptionLabels,
} from './questionFormatters';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  FileCode2,
  GitBranch,
  User,
} from 'lucide-react';

interface QuestionInteractiveCardProps {
  question: OpenQuestion;
  onAnswer: (questionId: string, selectedOptions: string[], text: string) => Promise<void>;
  onDismiss: (questionId: string) => Promise<void>;
  canAnswer?: boolean;
  isArchived?: boolean;
  isProfileLoading?: boolean;
}

function getActorLabel(question: OpenQuestion): string | null {
  const actor = question.answered_by;
  if (!actor) return null;
  const displayName = actor.name?.trim() || actor.full_name?.trim() || actor.username?.trim();
  if (!displayName) return null;
  const role = actor.project_role?.trim() || actor.role?.trim() || actor.primary_role?.trim();
  return role ? `${displayName} (${role})` : displayName;
}

export const QuestionInteractiveCard: React.FC<QuestionInteractiveCardProps> = ({
  question,
  onAnswer,
  onDismiss,
  canAnswer = true,
  isArchived = false,
  isProfileLoading = false,
}) => {
  const [actionError, setActionError] = useState<string | null>(null);

  const statusMeta = QUESTION_STATUS_META[question.status] ?? QUESTION_STATUS_META.OPEN;
  const isOpen = question.status === 'OPEN';
  const isAnswered = question.status === 'ANSWERED';
  const isApplied = question.status === 'APPLIED';
  const isDismissed = question.status === 'DISMISSED';

  const resolvedOptionLabels = resolveSelectedOptionLabels(question);
  const answeredByLabel = getActorLabel(question);
  const answerSourceMeta = getQuestionAnswerSourceMeta(question.answer_source, question.status);
  const projectKey = question.project_key?.trim() || '';
  const storyKey = question.story_key?.trim() || '';
  const changeKey = question.change_key?.trim() || '';
  const repositoryName = question.repository_name?.trim() || '';
  const appliedFiles = Array.isArray(question.applied_files)
    ? question.applied_files.filter((file) => typeof file === 'string' && file.trim() !== '')
    : [];

  const handleAnswer = async (selectedOptions: string[], text: string) => {
    setActionError(null);
    try {
      await onAnswer(question.id, selectedOptions, text);
    } catch (error) {
      setActionError(mapQuestionActionError(error, 'answer'));
      throw error;
    }
  };

  const handleDismiss = async () => {
    setActionError(null);
    try {
      await onDismiss(question.id);
    } catch (error) {
      setActionError(mapQuestionActionError(error, 'dismiss'));
      throw error;
    }
  };

  return (
    <Card
      data-container="question-card"
      className={`overflow-hidden shadow-sm transition ${
        isDismissed
          ? 'border-slate-200 bg-slate-50/40 opacity-80'
          : isOpen && question.is_blocking
            ? 'border-amber-300 border-l-4 border-l-amber-500'
            : 'border-slate-200'
      }`}
    >
      <CardHeader className="bg-slate-50/70 border-b border-slate-100 py-3 px-5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {projectKey && (
              <Link
                to={getQuestionProjectPath(projectKey)}
                className="font-mono font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 px-2 py-0.5 rounded transition-colors"
              >
                {projectKey}
              </Link>
            )}

            {storyKey &&
              (projectKey ? (
                <Link
                  to={getQuestionStoryPath(projectKey, storyKey)}
                  className="font-mono font-semibold text-slate-800 bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 px-2 py-0.5 rounded transition-colors"
                >
                  {storyKey}
                </Link>
              ) : (
                <span className="font-mono font-semibold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded">
                  {storyKey}
                </span>
              ))}

            {changeKey &&
              (projectKey ? (
                <Link
                  to={getQuestionChangePath(projectKey, changeKey)}
                  className="font-mono font-semibold text-slate-800 bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 px-2 py-0.5 rounded transition-colors"
                >
                  {changeKey}
                </Link>
              ) : (
                <span className="font-mono font-semibold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded">
                  {changeKey}
                </span>
              ))}

            {repositoryName &&
              (projectKey ? (
                <Link
                  to={getQuestionRepositoryPath(projectKey, repositoryName)}
                  className="inline-flex items-center gap-1 font-mono text-slate-700 bg-slate-100 border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 px-2 py-0.5 rounded transition-colors"
                >
                  <GitBranch className="w-3 h-3 text-slate-500" />
                  <span>{repositoryName}</span>
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1 font-mono text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                  <GitBranch className="w-3 h-3 text-slate-500" />
                  <span>{repositoryName}</span>
                </span>
              ))}

            <span className="font-mono font-bold text-slate-800 bg-slate-200/70 px-2 py-0.5 rounded">
              {question.phase}
            </span>

            {question.is_blocking && (
              <Badge variant="destructive" className="flex items-center gap-1 text-[10px]">
                <AlertCircle className="w-3 h-3" />
                <span>Bloqueante</span>
              </Badge>
            )}
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
            <span>{statusMeta.label}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <User className="w-3 h-3 text-slate-400" />
            <span>Formulada por </span>
            <span className="font-semibold text-slate-700">{question.asked_by || 'ANTIGRAVITY'}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3 h-3 text-slate-400" />
            <span>{formatQuestionTimestamp(question.created_at)}</span>
          </span>
        </div>
      </CardHeader>

      <CardContent className="p-5 space-y-4">
        <div className="text-base font-semibold text-slate-900 leading-snug">
          {question.question_text || question.question}
        </div>

        {question.context && (
          <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-200/80 text-xs text-slate-700">
            <SafeMarkdownContent
              content={question.context}
              className="prose prose-slate prose-xs max-w-none"
            />
          </div>
        )}

        {actionError && (
          <div
            data-container="question-card-error"
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{actionError}</span>
          </div>
        )}

        {isOpen && (
          <QuestionAnswerForm
            question={question}
            onAnswer={handleAnswer}
            onDismiss={handleDismiss}
            canAnswer={canAnswer}
            isArchived={isArchived}
            isProfileLoading={isProfileLoading}
            onActionStart={() => setActionError(null)}
          />
        )}

        {(isAnswered || isApplied) && (
          <div
            className={`rounded-lg border p-3.5 text-xs space-y-2 ${
              isApplied
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                : 'bg-indigo-50/70 border-indigo-200 text-indigo-900'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Respuesta registrada</span>
              </span>
              {isAnswered && (
                <span className="text-[11px] font-medium text-indigo-700">
                  Pendiente de aplicación en disco
                </span>
              )}
            </div>

            {resolvedOptionLabels.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium">Opción:</span>
                {resolvedOptionLabels.map((label, idx) => (
                  <span
                    key={`${label}-${idx}`}
                    className={`rounded-full px-2 py-0.5 font-medium border ${
                      isApplied
                        ? 'bg-white border-emerald-200 text-emerald-800'
                        : 'bg-white border-indigo-200 text-indigo-800'
                    }`}
                  >
                    {label}
                  </span>
                ))}
              </div>
            )}

            {question.answer_text && (
              <div className="italic whitespace-pre-wrap">&ldquo;{question.answer_text}&rdquo;</div>
            )}

            {(answeredByLabel || answerSourceMeta || question.answered_at) && (
              <div
                className={`flex flex-wrap items-center gap-2 text-[11px] pt-1 ${
                  isApplied ? 'text-emerald-700' : 'text-indigo-700'
                }`}
              >
                {answeredByLabel && (
                  <span>
                    Respondida por <span className="font-semibold">{answeredByLabel}</span>
                  </span>
                )}
                {answerSourceMeta && (
                  <span
                    data-container="question-answer-source-badge"
                    className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold ${answerSourceMeta.badgeClass}`}
                  >
                    {answerSourceMeta.label}
                  </span>
                )}
                {question.answered_at && (
                  <span>{formatQuestionTimestamp(question.answered_at)}</span>
                )}
              </div>
            )}
          </div>
        )}

        {isApplied && (
          <div
            data-container="question-applied-trace"
            className="rounded-lg border border-emerald-200 bg-white p-3.5 text-xs space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                <FileCode2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Trazabilidad de aplicación</span>
              </span>
              {question.applied_at && (
                <span className="text-[11px] text-slate-500">
                  Aplicada el {formatQuestionTimestamp(question.applied_at)}
                </span>
              )}
            </div>

            {question.applied_note && (
              <p className="text-slate-700 leading-relaxed">{question.applied_note}</p>
            )}

            {appliedFiles.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {appliedFiles.map((filePath) => (
                  <code
                    key={filePath}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-700"
                  >
                    {filePath}
                  </code>
                ))}
              </div>
            )}

            {!question.applied_note && appliedFiles.length === 0 && (
              <p className="text-slate-500">Marcada como aplicada sin nota adicional ni lista de archivos.</p>
            )}
          </div>
        )}

        {isDismissed && (
          <div className="rounded-lg border border-slate-200 bg-slate-100/70 p-3 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Ban className="w-3.5 h-3.5 text-slate-500" />
              <span>Pregunta descartada (solo lectura)</span>
            </span>
            {(answeredByLabel || answerSourceMeta || question.answered_at) && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                {answerSourceMeta && (
                  <span
                    data-container="question-answer-source-badge"
                    className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold ${answerSourceMeta.badgeClass}`}
                  >
                    {answerSourceMeta.label}
                  </span>
                )}
                {(answeredByLabel || question.answered_at) && (
                  <span>
                    {answeredByLabel ? `${answeredByLabel} · ` : ''}
                    {question.answered_at ? formatQuestionTimestamp(question.answered_at) : ''}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

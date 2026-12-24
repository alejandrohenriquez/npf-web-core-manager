import React, { useEffect, useMemo, useState } from 'react';
import { Dialog } from '../../components/ui/dialog';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import { changesService } from '../../services/changesService';
import { Change, Epic, Story, StoryPriority } from '../../types';
import { mapGroupChangesError } from './changeFormatters';

export interface GroupIntoStoryDialogProps {
  open: boolean;
  onClose: () => void;
  projectKey: string;
  selectedChangeIds: string[];
  selectedChanges?: Change[];
  existingStories: Story[];
  epics?: Epic[];
  onSuccess: () => void;
}

const PRIORITY_OPTIONS: StoryPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

function parseExternalRefs(raw: string): string[] {
  const parts = raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  return Array.from(new Set(parts));
}

export const GroupIntoStoryDialog: React.FC<GroupIntoStoryDialogProps> = ({
  open,
  onClose,
  projectKey,
  selectedChangeIds,
  selectedChanges = [],
  existingStories,
  epics = [],
  onSuccess,
}) => {
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<StoryPriority>('MEDIUM');
  const [epicRef, setEpicRef] = useState('');
  const [externalRefsInput, setExternalRefsInput] = useState('');
  const [targetStoryRef, setTargetStoryRef] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const resetForm = () => {
    setMode('new');
    setTitle('');
    setDescription('');
    setPriority('MEDIUM');
    setEpicRef('');
    setExternalRefsInput('');
    setTargetStoryRef('');
    setError(null);
    setSubmitting(false);
  };

  useEffect(() => {
    if (!open) {
      resetForm();
    }
  }, [open]);

  const alreadyGroupedChanges = useMemo(
    () => selectedChanges.filter((ch) => Boolean(ch.story_id)),
    [selectedChanges],
  );

  const handleClose = () => {
    if (submitting) return;
    resetForm();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (selectedChangeIds.length === 0) {
      setError('Debes seleccionar al menos un change para agrupar.');
      return;
    }

    if (mode === 'new') {
      const trimmedTitle = title.trim();
      if (!trimmedTitle) {
        setError('El título de la historia es obligatorio.');
        return;
      }

      setSubmitting(true);
      try {
        const externalRefs = parseExternalRefs(externalRefsInput);
        await changesService.groupChangesIntoStory(projectKey, {
          change_ids: selectedChangeIds,
          title: trimmedTitle,
          description: description.trim() ? description.trim() : undefined,
          priority,
          epic_ref: epicRef || undefined,
          external_refs: externalRefs.length > 0 ? externalRefs : undefined,
        });
        resetForm();
        onSuccess();
      } catch (err) {
        setError(mapGroupChangesError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!targetStoryRef) {
      setError('Selecciona una historia destino.');
      return;
    }

    setSubmitting(true);
    try {
      await changesService.attachChangesToStory(targetStoryRef, selectedChangeIds);
      resetForm();
      onSuccess();
    } catch (err) {
      setError(mapGroupChangesError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={`Agrupar ${selectedChangeIds.length} Changes en Historia`}
      containerName="group-into-story-dialog"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex border-b border-slate-200 pb-3 gap-4">
          <label className="flex items-center space-x-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="radio"
              checked={mode === 'new'}
              onChange={() => {
                setMode('new');
                setError(null);
              }}
              disabled={submitting}
              className="text-indigo-600"
            />
            <span>Crear Nueva Historia</span>
          </label>
          <label className="flex items-center space-x-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="radio"
              checked={mode === 'existing'}
              onChange={() => {
                setMode('existing');
                setError(null);
              }}
              disabled={submitting}
              className="text-indigo-600"
            />
            <span>Vincular a Historia Existente</span>
          </label>
        </div>

        {mode === 'new' && alreadyGroupedChanges.length > 0 && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              {alreadyGroupedChanges.length} change(s) seleccionado(s) ya están vinculados a otra
              historia ({alreadyGroupedChanges.map((c) => c.key || c.change_slug).join(', ')}). El
              servidor puede rechazar la creación con conflicto si no están sin agrupar.
            </span>
          </div>
        )}

        {mode === 'new' ? (
          <div className="space-y-3">
            <div>
              <label
                htmlFor="group-story-title"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Título de la Historia
              </label>
              <Input
                id="group-story-title"
                placeholder="Como usuario quiero..."
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (error) setError(null);
                }}
                disabled={submitting}
                required
              />
            </div>

            <div>
              <label
                htmlFor="group-story-description"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Descripción (opcional)
              </label>
              <textarea
                id="group-story-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={submitting}
                placeholder="Contexto funcional transversal..."
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-50"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="group-story-priority"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Prioridad
                </label>
                <select
                  id="group-story-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as StoryPriority)}
                  disabled={submitting}
                  className="w-full h-9 rounded-md border border-slate-300 bg-white px-3 py-1 text-sm shadow-sm focus:border-indigo-500 focus:outline-none"
                >
                  {PRIORITY_OPTIONS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="group-story-epic"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Épica (opcional)
                </label>
                <select
                  id="group-story-epic"
                  value={epicRef}
                  onChange={(e) => setEpicRef(e.target.value)}
                  disabled={submitting}
                  className="w-full h-9 rounded-md border border-slate-300 bg-white px-3 py-1 text-sm shadow-sm focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Sin épica</option>
                  {epics.map((epic) => (
                    <option key={epic.id} value={epic.key}>
                      {epic.key}: {epic.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="group-story-external-refs"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Referencias externas (opcional, separadas por coma)
              </label>
              <Input
                id="group-story-external-refs"
                placeholder="HU-12, JIRA-304"
                value={externalRefsInput}
                onChange={(e) => setExternalRefsInput(e.target.value)}
                disabled={submitting}
              />
            </div>
          </div>
        ) : (
          <div>
            <label
              htmlFor="group-story-existing"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Selecciona la Historia
            </label>
            <select
              id="group-story-existing"
              value={targetStoryRef}
              onChange={(e) => {
                setTargetStoryRef(e.target.value);
                if (error) setError(null);
              }}
              disabled={submitting}
              className="w-full h-9 rounded-md border border-slate-300 bg-white px-3 py-1 text-sm shadow-sm focus:border-indigo-500 focus:outline-none"
              required
            >
              <option value="">Selecciona...</option>
              {existingStories.map((s) => (
                <option key={s.id} value={s.key}>
                  {s.key}: {s.title}
                </option>
              ))}
            </select>
          </div>
        )}

        {error && (
          <div
            data-container="group-into-story-error"
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex justify-end space-x-2 pt-4 border-t border-slate-100">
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
            {submitting ? 'Guardando...' : 'Agrupar Changes'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
};

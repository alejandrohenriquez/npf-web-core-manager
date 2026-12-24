import React, { useEffect, useState } from 'react';
import { Dialog } from '../../components/ui/dialog';
import { Button } from '../../components/ui/button';
import { AlertCircle } from 'lucide-react';
import { mapArtifactReviewError } from './changeFormatters';

interface RequestArtifactChangesDialogProps {
  open: boolean;
  onClose: () => void;
  artifactLabel: string;
  onSubmit: (reason: string) => Promise<void>;
}

export const RequestArtifactChangesDialog: React.FC<RequestArtifactChangesDialogProps> = ({
  open,
  onClose,
  artifactLabel,
  onSubmit,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setReason('');
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

  const handleClose = () => {
    if (submitting) return;
    setReason('');
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setError('Debes indicar el motivo de los ajustes solicitados.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onSubmit(trimmed);
      setReason('');
      setError(null);
      onClose();
    } catch (err) {
      setError(mapArtifactReviewError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="Solicitar cambios en artefacto"
      containerName="request-changes-dialog"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-xs text-slate-600">
          Artefacto: <span className="font-mono font-semibold text-slate-900">{artifactLabel}</span>
        </p>

        <div>
          <label
            htmlFor="request-changes-reason"
            className="block text-xs font-semibold text-slate-700 mb-1"
          >
            Motivo / ajustes requeridos
          </label>
          <textarea
            id="request-changes-reason"
            rows={4}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (error) setError(null);
            }}
            disabled={submitting}
            placeholder="Describe qué debe corregirse o completarse en el artefacto..."
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-50"
          />
        </div>

        {error && (
          <div
            data-container="request-changes-error"
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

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
            {submitting ? 'Enviando...' : 'Solicitar cambios'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
};

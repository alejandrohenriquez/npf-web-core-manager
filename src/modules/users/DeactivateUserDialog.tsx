import React, { useState } from 'react';
import { AlertCircle, AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Dialog } from '../../components/ui/dialog';
import { useUpdateLocalUserMutation } from '../../hooks/useAdminUsersQuery';
import { ApiError } from '../../services/apiClient';
import { UserResponse } from '../../types';

interface DeactivateUserDialogProps {
  user: UserResponse | null;
  onClose: () => void;
  onDeactivated: (updated: UserResponse) => void;
}

function mapDeactivateError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'CANNOT_DEACTIVATE_SELF') {
      return 'No puedes desactivar tu propia cuenta mientras tienes la sesión activa.';
    }
    if (error.code === 'LAST_SYSTEM_ADMIN_REQUIRED') {
      return 'No se puede desactivar al último Administrador del Sistema activo.';
    }
    if (error.code === 'FORBIDDEN' || error.status === 403) {
      return 'No tienes privilegios de Administrador del Sistema para desactivar esta cuenta.';
    }
    return error.message;
  }
  return 'No se pudo desactivar la cuenta. Verifica la conectividad con el servidor.';
}

export const DeactivateUserDialog: React.FC<DeactivateUserDialogProps> = ({
  user,
  onClose,
  onDeactivated,
}) => {
  const updateMutation = useUpdateLocalUserMutation();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!user) return null;

  const handleClose = () => {
    setErrorMessage(null);
    onClose();
  };

  const handleConfirm = async () => {
    setErrorMessage(null);
    try {
      const updated = await updateMutation.mutateAsync({
        userId: user.id,
        payload: { is_active: false },
      });
      onDeactivated(updated);
    } catch (err) {
      setErrorMessage(mapDeactivateError(err));
    }
  };

  return (
    <Dialog
      open={Boolean(user)}
      onClose={handleClose}
      title="Confirmar desactivación de cuenta"
      containerName="users-status-confirm-dialog"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
          <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium">
              ¿Desactivar la cuenta de <strong>{user.full_name || user.username}</strong> ({user.username})?
            </p>
            <p className="text-xs text-amber-800">
              Esta acción impedirá nuevos inicios de sesión y revocará de inmediato todas las sesiones activas de este usuario.
            </p>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <Button type="button" variant="outline" size="sm" onClick={handleClose} disabled={updateMutation.isPending}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={() => void handleConfirm()}
            disabled={updateMutation.isPending}
            className="gap-1.5"
          >
            {updateMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            <span>Confirmar desactivación</span>
          </Button>
        </div>
      </div>
    </Dialog>
  );
};

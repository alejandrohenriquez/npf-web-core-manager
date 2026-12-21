import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, RotateCcw, Trash2 } from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';

export interface SecretRotationFieldProps {
  id: string;
  name: string;
  label: string;
  hasSecret: boolean;
  maskedValue: string | null;
  draftValue: string;
  onDraftChange: (value: string) => void;
  clearRequested: boolean;
  onClearToggle: (clear: boolean) => void;
  disabled?: boolean;
  placeholder?: string;
  clearButtonLabel?: string;
  undoClearButtonLabel?: string;
  helperText?: string;
  maxLength?: number;
  error?: string | null;
}

export const SecretRotationField: React.FC<SecretRotationFieldProps> = ({
  id,
  name,
  label,
  hasSecret,
  maskedValue,
  draftValue,
  onDraftChange,
  clearRequested,
  onClearToggle,
  disabled = false,
  placeholder = 'Ingresa un nuevo valor para rotar',
  clearButtonLabel = 'Limpiar secreto',
  undoClearButtonLabel = 'Deshacer limpieza',
  helperText,
  maxLength = 512,
  error,
}) => {
  const [isRevealed, setIsRevealed] = useState(false);

  const canRevealDraft = !disabled && !clearRequested && draftValue.length > 0;

  useEffect(() => {
    if (!canRevealDraft && isRevealed) {
      setIsRevealed(false);
    }
  }, [canRevealDraft, isRevealed]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextValue = e.target.value;
    if (nextValue.length === 0) {
      setIsRevealed(false);
    }
    onDraftChange(nextValue);
  };

  const handleClearClick = () => {
    setIsRevealed(false);
    if (clearRequested) {
      onClearToggle(false);
    } else {
      onDraftChange('');
      onClearToggle(true);
    }
  };

  const displayedMasked = maskedValue && maskedValue.trim() ? maskedValue : '••••••••••••';

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="block text-xs font-semibold text-slate-700">
          {label}
        </label>
        <div className="flex items-center gap-2">
          {clearRequested ? (
            <Badge variant="warning" className="text-[11px] font-medium px-2 py-0.5">
              Se eliminará al guardar
            </Badge>
          ) : hasSecret ? (
            <Badge variant="success" className="text-[11px] font-medium px-2 py-0.5 gap-1">
              <Lock className="w-3 h-3" aria-hidden="true" />
              <span>Configurado</span>
            </Badge>
          ) : (
            <Badge variant="secondary" className="text-[11px] font-medium px-2 py-0.5">
              No configurado
            </Badge>
          )}
        </div>
      </div>

      {/* Stored masked preview (read-only, never placed inside editable input) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-slate-500 shrink-0">Valor guardado:</span>
          {clearRequested ? (
            <span className="font-mono text-amber-800 line-through truncate">
              {hasSecret ? displayedMasked : 'Sin valor'}
            </span>
          ) : hasSecret ? (
            <span
              data-testid={`${id}-masked-preview`}
              className="font-mono text-slate-700 select-none truncate"
            >
              {displayedMasked}
            </span>
          ) : (
            <span className="text-slate-400 italic">No configurado</span>
          )}
        </div>

        {(hasSecret || clearRequested) && (
          <button
            type="button"
            onClick={handleClearClick}
            disabled={disabled}
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors text-red-700 hover:bg-red-50 disabled:opacity-50 disabled:pointer-events-none"
          >
            {clearRequested ? (
              <>
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>{undoClearButtonLabel}</span>
              </>
            ) : (
              <>
                <Trash2 className="w-3 h-3" aria-hidden="true" />
                <span>{clearButtonLabel}</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Write-only rotation input */}
      <div className="flex items-center gap-2">
        <Input
          id={id}
          name={name}
          type={isRevealed && canRevealDraft ? 'text' : 'password'}
          value={draftValue}
          onChange={handleInputChange}
          autoComplete="new-password"
          maxLength={maxLength}
          disabled={disabled || clearRequested}
          placeholder={
            clearRequested
              ? 'Secreto marcado para eliminación'
              : hasSecret
                ? 'Deja vacío para conservar o ingresa nuevo valor'
                : placeholder
          }
          className="flex-1 font-mono text-xs"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!canRevealDraft}
          aria-pressed={isRevealed && canRevealDraft}
          aria-label={isRevealed ? `Ocultar nuevo ${label}` : `Mostrar nuevo ${label}`}
          onClick={() => setIsRevealed((prev) => !prev)}
          className="shrink-0 h-9 gap-1.5 text-xs"
        >
          {isRevealed && canRevealDraft ? (
            <>
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ocultar</span>
            </>
          ) : (
            <>
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mostrar</span>
            </>
          )}
        </Button>
      </div>

      {error ? (
        <p role="alert" className="text-xs text-red-700 font-medium">
          {error}
        </p>
      ) : helperText ? (
        <p className="text-[11px] text-slate-500">{helperText}</p>
      ) : null}
    </div>
  );
};

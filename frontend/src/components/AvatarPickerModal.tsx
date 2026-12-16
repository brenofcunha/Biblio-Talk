import { useEffect, useState } from 'react';
import {
  AVATAR_PRESETS,
  BANNER_PRESETS,
  DEFAULT_ACCENT_COLOR,
} from '../constants/profilePresets';
import {
  processAvatarImage,
  processBannerImage,
  type ProcessedImageResult,
} from '../utils/imageProcessor';

interface AvatarPickerModalProps {
  mode: 'avatar' | 'banner';
  currentValue?: string | null;
  accentColor?: string | null;
  onClose: () => void;
  onSelectPreset: (presetId: string) => Promise<void>;
  onUploadFile: (file: File) => Promise<void>;
  onRemove: () => Promise<void>;
}

export function AvatarPickerModal({
  mode,
  currentValue,
  accentColor,
  onClose,
  onSelectPreset,
  onUploadFile,
  onRemove,
}: AvatarPickerModalProps) {
  const [tab, setTab] = useState<'presets' | 'upload'>('presets');
  const [selectedPreset, setSelectedPreset] = useState<string>(
    currentValue?.startsWith('preset:') ? currentValue : '',
  );
  const [processed, setProcessed] = useState<ProcessedImageResult | null>(null);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const presets = mode === 'avatar' ? AVATAR_PRESETS : BANNER_PRESETS;
  const ringColor = accentColor?.trim() || DEFAULT_ACCENT_COLOR;

  useEffect(() => {
    return () => {
      if (processed?.previewUrl) {
        URL.revokeObjectURL(processed.previewUrl);
      }
    };
  }, [processed]);

  const handleFileChange = async (file: File | null) => {
    setError(null);
    if (!file) return;
    setProcessing(true);
    try {
      if (processed?.previewUrl) {
        URL.revokeObjectURL(processed.previewUrl);
      }
      const next =
        mode === 'avatar' ? await processAvatarImage(file) : await processBannerImage(file);
      setProcessed(next);
    } catch (err) {
      setProcessed(null);
      setError(err instanceof Error ? err.message : 'Falha ao processar imagem.');
    } finally {
      setProcessing(false);
    }
  };

  const handleApply = async () => {
    setSaving(true);
    setError(null);
    try {
      if (tab === 'presets') {
        if (!selectedPreset) return;
        await onSelectPreset(selectedPreset);
      } else {
        if (!processed?.file) return;
        await onUploadFile(processed.file);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível aplicar a mídia.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    setSaving(true);
    setError(null);
    try {
      await onRemove();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível remover.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-picker-title"
    >
      <div className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3">
          <h2 id="media-picker-title" className="font-headline text-[22px] font-semibold">
            {mode === 'avatar' ? 'Personalizar avatar' : 'Personalizar banner'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-10 h-10 inline-flex items-center justify-center rounded-full hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Mode Tabs */}
        <div
          role="tablist"
          className="inline-flex p-1 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'presets'}
            onClick={() => setTab('presets')}
            className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-[13px] font-semibold transition-colors ${
              tab === 'presets'
                ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
            }`}
          >
            {mode === 'avatar' ? 'Avatares do Biblio-Talk' : 'Banners do Biblio-Talk'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'upload'}
            onClick={() => setTab('upload')}
            className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-[13px] font-semibold transition-colors ${
              tab === 'upload'
                ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
            }`}
          >
            Enviar do dispositivo
          </button>
        </div>

        {tab === 'presets' ? (
          mode === 'avatar' ? (
            <div className="grid grid-cols-5 gap-3">
              {presets.map((preset) => {
                const active = selectedPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setSelectedPreset(preset.id)}
                    title={preset.label}
                    aria-label={preset.label}
                    aria-pressed={active}
                    style={active ? { borderColor: ringColor } : undefined}
                    className={`p-1.5 rounded-full border-2 transition-transform hover:scale-105 flex items-center justify-center ${
                      active
                        ? 'ring-2 ring-offset-2 ring-light-primary dark:ring-dark-primary'
                        : 'border-transparent hover:border-light-outline-variant dark:hover:border-dark-outline-variant'
                    }`}
                  >
                    <img
                      src={preset.src}
                      alt={preset.label}
                      className="w-14 h-14 rounded-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {presets.map((preset) => {
                const active = selectedPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setSelectedPreset(preset.id)}
                    aria-pressed={active}
                    style={active ? { borderColor: ringColor } : undefined}
                    className={`rounded-xl overflow-hidden border-2 text-left transition-all ${
                      active
                        ? 'ring-2 ring-offset-1 ring-light-primary dark:ring-dark-primary'
                        : 'border-light-outline-variant dark:border-dark-outline-variant'
                    }`}
                  >
                    <img
                      src={preset.src}
                      alt={preset.label}
                      className="w-full h-20 object-cover"
                    />
                    <p className="px-2.5 py-1.5 text-[12px] font-medium truncate">
                      {preset.label}
                    </p>
                  </button>
                );
              })}
            </div>
          )
        ) : (
          <div className="flex flex-col items-center gap-4 py-2">
            <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
              {mode === 'avatar'
                ? 'Selecione uma imagem (JPEG, PNG ou WebP até 5 MB). Ela será recortada em 1:1 (400×400) e otimizada em WebP.'
                : 'Selecione uma imagem (JPEG, PNG ou WebP até 5 MB). Ela será recortada em 3:1 (1200×400) e otimizada em WebP.'}
            </p>

            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
              className="text-[13px] file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-light-outline-variant dark:file:border-dark-outline-variant file:bg-light-surface-container-low dark:file:bg-dark-surface-container-low file:text-[13px] file:font-semibold"
            />

            {processing && (
              <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Recortando e otimizando imagem...
              </p>
            )}

            {processed && (
              <div className="w-full flex flex-col items-center gap-2">
                <span className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Pré-visualização ({Math.max(1, Math.round(processed.file.size / 1024))} KB · WebP)
                </span>
                {mode === 'avatar' ? (
                  <img
                    src={processed.previewUrl}
                    alt="Pré-visualização do avatar"
                    style={{ borderColor: ringColor }}
                    className="w-28 h-28 rounded-full object-cover border-4"
                  />
                ) : (
                  <img
                    src={processed.previewUrl}
                    alt="Pré-visualização do banner"
                    className="w-full h-32 rounded-xl object-cover border border-light-outline-variant dark:border-dark-outline-variant"
                  />
                )}
              </div>
            )}
          </div>
        )}

        {error && (
          <p role="alert" className="text-[13px] text-light-error dark:text-dark-error">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          {currentValue ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleRemove()}
              className="min-h-[40px] px-3 py-1.5 rounded-lg text-[13px] font-medium text-light-error dark:text-dark-error hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/30 disabled:opacity-50"
            >
              {mode === 'avatar' ? 'Remover avatar' : 'Remover banner'}
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-semibold"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={
                saving ||
                processing ||
                (tab === 'presets' ? !selectedPreset : !processed?.file)
              }
              onClick={() => void handleApply()}
              className="min-h-[40px] px-4 py-1.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[13px] font-semibold disabled:opacity-50"
            >
              {saving ? 'Aplicando...' : 'Aplicar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

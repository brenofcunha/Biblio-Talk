import { useEffect, useState, type FormEvent } from 'react';
import type { BugCategory, BugSeverity } from '../services/api';

interface BugReportModalProps {
  currentScreen: string;
  theme: 'light' | 'dark';
  onClose: () => void;
  onSubmit: (input: {
    title: string;
    description: string;
    category: BugCategory;
    severity: BugSeverity;
    pageUrl?: string;
    screenName?: string;
    stepsToReproduce?: string;
    clientMetadata?: Record<string, unknown>;
    screenshotFile?: File | null;
  }) => Promise<unknown>;
}

const CATEGORIES: { id: BugCategory; label: string }[] = [
  { id: 'ui', label: 'Interface / Visual' },
  { id: 'books', label: 'Livros / Busca / Capas' },
  { id: 'feed', label: 'Feed / Interação social' },
  { id: 'notes', label: 'Notas / Anexos' },
  { id: 'profile', label: 'Perfil / Privacidade' },
  { id: 'auth', label: 'Login / Conta' },
  { id: 'performance', label: 'Lentidão / Desempenho' },
  { id: 'other', label: 'Outro' },
];

const SEVERITIES: { id: BugSeverity; label: string }[] = [
  { id: 'low', label: 'Baixa (cosmético)' },
  { id: 'medium', label: 'Média (incomoda, mas há contorno)' },
  { id: 'high', label: 'Alta (quebra funcionalidade)' },
  { id: 'critical', label: 'Crítica (impede usar o app)' },
];

export function BugReportModal({
  currentScreen,
  theme,
  onClose,
  onSubmit,
}: BugReportModalProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<BugCategory>('ui');
  const [severity, setSeverity] = useState<BugSeverity>('medium');
  const [description, setDescription] = useState('');
  const [stepsToReproduce, setStepsToReproduce] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!screenshotFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(screenshotFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [screenshotFile]);

  const handleFileChange = (file: File | null) => {
    setError(null);
    if (!file) {
      setScreenshotFile(null);
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Use uma imagem PNG, JPEG ou WebP para a captura de tela.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('A captura de tela deve ter no máximo 5 MB.');
      return;
    }
    setScreenshotFile(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (title.trim().length < 3) {
      setError('Informe um título com pelo menos 3 caracteres.');
      return;
    }
    if (description.trim().length < 10) {
      setError('Descreva o problema com pelo menos 10 caracteres.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim(),
        category,
        severity,
        pageUrl: window.location.href,
        screenName: currentScreen,
        stepsToReproduce: stepsToReproduce.trim() || undefined,
        screenshotFile,
        clientMetadata: {
          userAgent: navigator.userAgent,
          viewport: `${window.innerWidth}x${window.innerHeight}`,
          language: navigator.language,
          theme,
        },
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar o reporte.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bug-report-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-4 max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span
              className="material-symbols-outlined text-[22px] text-light-primary dark:text-dark-primary"
              aria-hidden="true"
            >
              bug_report
            </span>
            <h2 id="bug-report-modal-title" className="font-headline text-[22px] font-semibold">
              Reportar um bug
            </h2>
          </div>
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

        <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Encontrou algo inesperado na tela <strong className="text-light-on-surface dark:text-dark-on-surface">{currentScreen}</strong>? Envie os detalhes abaixo — a rota e o tamanho da tela serão capturados automaticamente.
        </p>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="bug-title" className="text-[13px] font-medium">
            Título do problema
          </label>
          <input
            id="bug-title"
            type="text"
            required
            minLength={3}
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: Capa do livro não carrega ao adicionar na estante"
            className="min-h-[42px] px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="bug-category" className="text-[13px] font-medium">
              Área afetada
            </label>
            <select
              id="bug-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as BugCategory)}
              className="min-h-[42px] px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[13px]"
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="bug-severity" className="text-[13px] font-medium">
              Severidade
            </label>
            <select
              id="bug-severity"
              value={severity}
              onChange={(e) => setSeverity(e.target.value as BugSeverity)}
              className="min-h-[42px] px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[13px]"
            >
              {SEVERITIES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="bug-description" className="text-[13px] font-medium">
            O que aconteceu?
          </label>
          <textarea
            id="bug-description"
            rows={3}
            required
            minLength={10}
            maxLength={4000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Descreva o erro que ocorreu e o que você esperava que acontecesse..."
            className="px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="bug-steps" className="text-[13px] font-medium">
            Passos para reproduzir (opcional)
          </label>
          <textarea
            id="bug-steps"
            rows={2}
            maxLength={3000}
            value={stepsToReproduce}
            onChange={(e) => setStepsToReproduce(e.target.value)}
            placeholder="1. Abri a tela Busca&#10;2. Cliquei em..."
            className="px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[13px]"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="bug-screenshot" className="text-[13px] font-medium">
            Captura de tela (opcional, PNG/JPEG/WebP até 5 MB)
          </label>
          <input
            id="bug-screenshot"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
            className="text-[13px] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-light-outline-variant dark:file:border-dark-outline-variant file:bg-light-surface-container-low dark:file:bg-dark-surface-container-low file:text-[12px] file:font-semibold"
          />
          {previewUrl && (
            <div className="relative mt-1">
              <img
                src={previewUrl}
                alt="Pré-visualização da captura de tela"
                className="w-full max-h-40 object-cover rounded-lg border border-light-outline-variant dark:border-dark-outline-variant"
              />
              <button
                type="button"
                onClick={() => setScreenshotFile(null)}
                className="absolute top-2 right-2 px-2 py-1 rounded-md bg-black/65 text-white text-[11px] font-semibold"
              >
                Remover
              </button>
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="text-[13px] text-light-error dark:text-dark-error">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-semibold"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[42px] px-5 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[13px] font-semibold hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? 'Enviando...' : 'Enviar reporte'}
          </button>
        </div>
      </form>
    </div>
  );
}

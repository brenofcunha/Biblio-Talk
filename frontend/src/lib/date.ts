export function isValidDateString(value?: string | null): boolean {
  if (!value || typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return !Number.isNaN(Date.parse(trimmed));
}

export function safeTimestamp(value?: string | null): number {
  if (!isValidDateString(value)) return 0;
  return Date.parse(value!.trim());
}

export function formatDatePtBr(value?: string | null, fallback = 'Recentemente'): string {
  if (!isValidDateString(value)) return fallback;
  const parsed = new Date(value!.trim());
  if (Number.isNaN(parsed.getTime())) return fallback;
  return parsed.toLocaleDateString('pt-BR');
}

export function formatRelativeDate(value?: string | null, fallback = 'Recentemente'): string {
  if (!isValidDateString(value)) return fallback;
  const parsed = new Date(value!.trim());
  if (Number.isNaN(parsed.getTime())) return fallback;

  const diffMs = Date.now() - parsed.getTime();
  if (diffMs < 0) return parsed.toLocaleDateString('pt-BR');

  const diffMinutes = Math.floor(diffMs / 60_000);
  if (diffMinutes < 1) return 'Agora mesmo';
  if (diffMinutes < 60) return `Há ${diffMinutes} min`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `Há ${diffHours} h`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Ontem';
  if (diffDays < 7) return `Há ${diffDays} dias`;

  return parsed.toLocaleDateString('pt-BR');
}

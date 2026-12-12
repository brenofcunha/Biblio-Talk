import type { BookStatus, NoteType } from '../types/biblio';

export const VALIDATION_LIMITS = {
  DISPLAY_NAME_MAX: 100,
  EMAIL_MAX: 200,
  BIO_MAX: 500,
  LOCATION_MAX: 100,
  ANNUAL_GOAL_MIN: 1,
  ANNUAL_GOAL_MAX: 1000,
  DAILY_GOAL_MIN: 1,
  DAILY_GOAL_MAX: 500,
  PAGES_MIN: 1,
  PAGES_MAX: 20000,
  RATING_MIN: 0,
  RATING_MAX: 5,
  NOTE_CONTENT_MAX: 4000,
  NOTE_QUOTE_MAX: 1000,
  REVIEW_MAX: 4000,
  LIST_TITLE_MAX: 120,
} as const;

export function sanitizeString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function isValidBookStatus(status: string): status is BookStatus {
  return (
    status === 'reading' ||
    status === 'want_to_read' ||
    status === 'finished' ||
    status === 'abandoned'
  );
}

export function isValidNoteType(type: string): type is NoteType {
  return type === 'quote' || type === 'reflection' || type === 'vocabulary';
}

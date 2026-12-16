import { useMemo, useState, type FormEvent } from 'react';
import { formatDatePtBr } from '../lib/date';
import { trackUsageEvent } from '../services/telemetry';
import { VALIDATION_LIMITS } from '../lib/validation';
import type { BookItem, NoteType, NoteVisibility, ReadingNoteItem } from '../types/biblio';

interface NotesScreenProps {
  userId: string | null;
  books: BookItem[];
  popularBooks: BookItem[];
  notes: ReadingNoteItem[];
  onAddNote: (input: {
    bookId: string;
    type: NoteType;
    page: number;
    content: string;
    quote?: string;
    visibility?: NoteVisibility;
    imageFile?: File | null;
  }) => Promise<unknown>;
  onUpdateNote: (
    noteId: string,
    updates: {
      type: NoteType;
      page: number;
      content: string;
      quote: string;
      visibility?: NoteVisibility;
      imageFile?: File | null;
      removeImage?: boolean;
    },
  ) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onPublishNote: (noteId: string) => Promise<void>;
  onSearchNotes: (query: string) => Promise<void>;
}

const NOTE_TYPES: { id: 'all' | NoteType; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'quote', label: 'Citações' },
  { id: 'reflection', label: 'Reflexões' },
  { id: 'vocabulary', label: 'Vocabulário' },
];

export function NotesScreen({
  userId,
  books,
  popularBooks,
  notes,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onPublishNote,
  onSearchNotes,
}: NotesScreenProps) {
  const [typeFilter, setTypeFilter] = useState<'all' | NoteType>('all');
  const [bookFilter, setBookFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searching, setSearching] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<ReadingNoteItem | null>(null);

  const selectableBooks = useMemo(() => {
    const map = new Map<string, BookItem>();
    for (const b of books) map.set(b.id, b);
    for (const b of popularBooks) {
      if (!map.has(b.id)) map.set(b.id, b);
    }
    return Array.from(map.values());
  }, [books, popularBooks]);

  const [formBookId, setFormBookId] = useState<string>(selectableBooks[0]?.id ?? '');
  const [formType, setFormType] = useState<NoteType>('quote');
  const [formPage, setFormPage] = useState<string>('1');
  const [formQuote, setFormQuote] = useState<string>('');
  const [formContent, setFormContent] = useState<string>('');
  const [formVisibility, setFormVisibility] = useState<NoteVisibility>('private');
  const [formImageFile, setFormImageFile] = useState<File | null>(null);
  const [formRemoveImage, setFormRemoveImage] = useState<boolean>(false);
  const [copiedSlugId, setCopiedSlugId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);

  const filteredNotes = useMemo(() => {
    return notes.filter((note) => {
      const matchesType = typeFilter === 'all' || note.type === typeFilter;
      const matchesBook = bookFilter === 'all' || note.bookId === bookFilter;
      return matchesType && matchesBook;
    });
  }, [notes, typeFilter, bookFilter]);

  const typeLabel = (t: NoteType) => {
    if (t === 'quote') return 'Citação';
    if (t === 'vocabulary') return 'Vocabulário';
    return 'Reflexão';
  };

  const openCreateModal = () => {
    setEditingNote(null);
    setFormError(null);
    const defaultBook = selectableBooks[0];
    setFormBookId(defaultBook?.id ?? '');
    setFormType('quote');
    setFormPage(String(defaultBook?.currentPage || 1));
    setFormQuote('');
    setFormContent('');
    setFormVisibility('private');
    setFormImageFile(null);
    setFormRemoveImage(false);
    setComposerOpen(true);
    trackUsageEvent({
      event_name: 'click_comment',
      screen: 'notas',
      user_id: userId,
      metadata: {
        source: 'notes_screen',
        mode: 'create',
        book_id: defaultBook?.id ?? null,
        book_title: defaultBook?.title ?? null,
      },
    });
  };

  const openEditModal = (note: ReadingNoteItem) => {
    setEditingNote(note);
    setFormError(null);
    setFormBookId(note.bookId);
    setFormType(note.type);
    setFormPage(String(note.page || 0));
    setFormQuote(note.quote || '');
    setFormContent(note.content);
    setFormVisibility(note.visibility || (note.isPublished ? 'public' : 'private'));
    setFormImageFile(null);
    setFormRemoveImage(false);
    setComposerOpen(true);
    trackUsageEvent({
      event_name: 'click_comment',
      screen: 'notas',
      user_id: userId,
      metadata: {
        source: 'notes_screen',
        mode: 'edit',
        book_id: note.bookId,
        book_title: note.bookTitle,
      },
    });
  };

  const handleSearchSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSearching(true);
    try {
      await onSearchNotes(searchQuery);
    } finally {
      setSearching(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!formContent.trim()) return;
    setSaving(true);
    setFormError(null);
    try {
      const pageNum = Number(formPage) || 0;
      const trimmedQuote = formQuote.trim();
      if (editingNote) {
        await onUpdateNote(editingNote.id, {
          type: formType,
          page: pageNum,
          content: formContent.trim(),
          quote: trimmedQuote,
          visibility: formVisibility,
          imageFile: formImageFile,
          removeImage: formRemoveImage,
        });
      } else {
        if (!formBookId) {
          setFormError('Selecione um livro para vincular a anotação.');
          return;
        }
        await onAddNote({
          bookId: formBookId,
          type: formType,
          page: pageNum,
          content: formContent.trim(),
          quote: trimmedQuote,
          visibility: formVisibility,
          imageFile: formImageFile,
        });
      }
      setComposerOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível salvar a anotação.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async (noteId: string) => {
    setPublishingId(noteId);
    try {
      await onPublishNote(noteId);
    } finally {
      setPublishingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
          {notes.length} {notes.length === 1 ? 'anotação registrada' : 'anotações registradas'}
        </p>

        <div className="flex items-center gap-2">
          {selectableBooks.length > 0 && (
            <select
              aria-label="Filtrar notas por livro"
              value={bookFilter}
              onChange={(e) => setBookFilter(e.target.value)}
              className="min-h-[40px] max-w-[180px] px-3 py-1.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface truncate"
            >
              <option value="all">Todos os livros</option>
              {selectableBooks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            disabled={selectableBooks.length === 0}
            onClick={openCreateModal}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[13px] font-semibold whitespace-nowrap disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span>Nova nota</span>
          </button>
        </div>
      </div>

      {/* Server search bar for notes */}
      <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
        <div className="relative flex-1">
          <span
            className="material-symbols-outlined text-[18px] absolute left-3 top-1/2 -translate-y-1/2 text-light-on-surface-variant dark:text-dark-on-surface-variant pointer-events-none"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar nas suas anotações..."
            aria-label="Buscar nas suas anotações"
            className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[13px]"
          />
        </div>
        <button
          type="submit"
          disabled={searching}
          className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-semibold hover:bg-light-surface-container dark:hover:bg-dark-surface-container whitespace-nowrap"
        >
          {searching ? 'Buscando...' : 'Filtrar'}
        </button>
      </form>

      {/* Type filter tabs */}
      <div
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
        role="tablist"
        aria-label="Filtrar por tipo de anotação"
      >
        {NOTE_TYPES.map((tab) => {
          const active = typeFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTypeFilter(tab.id)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
                active
                  ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                  : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {filteredNotes.length === 0 ? (
        <div className="p-6 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-start gap-3">
          <h3 className="font-headline text-[18px] font-semibold">Caderno sem anotações</h3>
          <p className="text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {selectableBooks.length === 0
              ? 'Adicione primeiro um livro à sua biblioteca na aba Busca para registrar citações e reflexões.'
              : 'Registre trechos marcantes, reflexões de capítulo ou palavras descobertas durante a leitura.'}
          </p>
          {selectableBooks.length > 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[14px] font-semibold"
            >
              Escrever primeira nota
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredNotes.map((note) => (
            <article
              key={note.id}
              className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-3"
            >
              <div className="flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-title text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                      {note.bookTitle}
                    </h3>
                    <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {note.bookAuthor} · {typeLabel(note.type)}
                      {note.page > 0 ? ` · p. ${note.page}` : ''}
                    </p>
                  </div>
                  {note.visibility !== 'private' && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container shrink-0">
                      {note.visibility === 'followers' ? 'Seguidores' : 'Pública'}
                    </span>
                  )}
                </div>

                {note.imageUrl && (
                  <img
                    src={note.imageUrl}
                    alt={`Anexo da anotação em ${note.bookTitle}`}
                    className="w-full max-h-56 object-cover rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60"
                  />
                )}

                {note.quote && (
                  <blockquote className="py-2 px-3 rounded-lg bg-light-surface-container dark:bg-dark-surface-container font-headline italic text-[16px] leading-[22px] text-light-on-surface dark:text-dark-on-surface">
                    “{note.quote}”
                  </blockquote>
                )}

                <p className="font-body text-[14px] leading-[21px] text-light-on-surface dark:text-dark-on-surface whitespace-pre-line">
                  {note.content}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                <time className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {formatDatePtBr(note.createdAt, 'Recentemente')}
                </time>
                <div className="flex items-center gap-1.5">
                  {note.shareSlug && note.visibility !== 'private' && (
                    <button
                      type="button"
                      onClick={() => {
                        const url = `${window.location.origin}/?note=${encodeURIComponent(note.shareSlug!)}`;
                        void navigator.clipboard?.writeText(url);
                        setCopiedSlugId(note.id);
                        window.setTimeout(() => setCopiedSlugId((cur) => (cur === note.id ? null : cur)), 2000);
                      }}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg text-[12px] font-medium text-light-primary dark:text-dark-primary hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                    >
                      {copiedSlugId === note.id ? 'Copiado!' : 'Link'}
                    </button>
                  )}
                  {!note.isPublished && (
                    <button
                      type="button"
                      disabled={publishingId === note.id}
                      onClick={() => void handlePublish(note.id)}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg text-[12px] font-medium text-light-primary dark:text-dark-primary hover:bg-light-surface-container dark:hover:bg-dark-surface-container disabled:opacity-50"
                    >
                      {publishingId === note.id ? 'Publicando...' : 'Publicar'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditModal(note)}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                  >
                    Editar
                  </button>
                  {confirmDeleteId === note.id ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await onDeleteNote(note.id);
                        setConfirmDeleteId(null);
                      }}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error text-[12px] font-semibold"
                    >
                      Confirmar
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(note.id)}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg text-[12px] font-medium text-light-error dark:text-dark-error hover:bg-light-error-container/50 dark:hover:bg-dark-error-container/30"
                    >
                      Excluir
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Note Composer Modal */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="note-composer-title"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="note-composer-title" className="font-headline text-[22px] font-semibold">
                {editingNote ? 'Editar anotação' : 'Nova anotação'}
              </h2>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                aria-label="Fechar"
                className="w-10 h-10 inline-flex items-center justify-center rounded-full hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {!editingNote && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="note-book" className="text-[13px] font-medium">
                  Livro
                </label>
                <select
                  id="note-book"
                  value={formBookId}
                  onChange={(e) => setFormBookId(e.target.value)}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
                  required
                >
                  {selectableBooks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title} — {b.author}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="note-type" className="text-[13px] font-medium">
                  Tipo
                </label>
                <select
                  id="note-type"
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as NoteType)}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
                >
                  <option value="quote">Citação</option>
                  <option value="reflection">Reflexão</option>
                  <option value="vocabulary">Vocabulário</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="note-page" className="text-[13px] font-medium">
                  Página
                </label>
                <input
                  id="note-page"
                  type="number"
                  min={0}
                  max={VALIDATION_LIMITS.PAGES_MAX}
                  value={formPage}
                  onChange={(e) => setFormPage(e.target.value)}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px] font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="note-quote" className="text-[13px] font-medium">
                Trecho citado (opcional)
              </label>
              <textarea
                id="note-quote"
                rows={2}
                maxLength={VALIDATION_LIMITS.NOTE_QUOTE_MAX}
                value={formQuote}
                onChange={(e) => setFormQuote(e.target.value)}
                placeholder="Transcreva a passagem do livro..."
                className="px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="note-content" className="text-[13px] font-medium">
                Sua anotação
              </label>
              <textarea
                id="note-content"
                rows={4}
                maxLength={VALIDATION_LIMITS.NOTE_CONTENT_MAX}
                value={formContent}
                onChange={(e) => setFormContent(e.target.value)}
                placeholder="Escreva sua reflexão ou comentário..."
                className="px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="note-visibility" className="text-[13px] font-medium">
                Visibilidade
              </label>
              <select
                id="note-visibility"
                value={formVisibility}
                onChange={(e) => setFormVisibility(e.target.value as NoteVisibility)}
                className="min-h-[44px] px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
              >
                <option value="private">Privada (somente você)</option>
                <option value="followers">Apenas seguidores</option>
                <option value="public">Pública (visível no feed)</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="note-image" className="text-[13px] font-medium">
                Foto da página ou trecho (opcional, até 5 MB)
              </label>
              <input
                id="note-image"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setFormImageFile(file);
                  if (file) setFormRemoveImage(false);
                }}
                className="text-[13px] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-light-outline-variant dark:file:border-dark-outline-variant file:bg-light-surface-container-low dark:file:bg-dark-surface-container-low file:text-[12px] file:font-semibold"
              />
              {editingNote?.imageUrl && !formRemoveImage && !formImageFile && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Imagem anexada atualmente
                  </span>
                  <button
                    type="button"
                    onClick={() => setFormRemoveImage(true)}
                    className="text-[12px] font-medium text-light-error dark:text-dark-error hover:underline"
                  >
                    Remover imagem
                  </button>
                </div>
              )}
            </div>

            {formError && (
              <p role="alert" className="text-[13px] text-light-error dark:text-dark-error">
                {formError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[14px] font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || !formContent.trim()}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[14px] font-semibold disabled:opacity-50"
              >
                {saving ? 'Salvando...' : 'Salvar nota'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

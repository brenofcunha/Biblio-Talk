import { useEffect, useState, type FormEvent } from 'react';
import {
  ACCENT_PALETTES,
  DEFAULT_ACCENT_COLOR,
  FAVORITE_GENRE_OPTIONS,
  resolveBannerSrc,
} from '../constants/profilePresets';
import { formatDatePtBr } from '../lib/date';
import { VALIDATION_LIMITS } from '../lib/validation';
import type { BugReport, SocialUser } from '../services/api';
import type {
  BookItem,
  ReadingNoteItem,
  SessionSummaryItem,
  UserProfileView,
} from '../types/biblio';
import { AvatarPickerModal } from './AvatarPickerModal';
import { BookCover } from './BookCover';
import { UserAvatar } from './UserAvatar';

interface ProfileScreenProps {
  profile: UserProfileView;
  books: BookItem[];
  notes: ReadingNoteItem[];
  recentActivity: SessionSummaryItem[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSignOut: () => Promise<void>;
  onUpdateGoals: (updates: {
    annualGoal: number;
    dailyPagesGoal: number;
    isPublic: boolean;
  }) => Promise<void>;
  onUpdateProfile: (updates: {
    displayName?: string;
    bio?: string;
    location?: string;
    avatarUrl?: string | null;
    bannerUrl?: string | null;
    accentColor?: string;
    favoriteGenres?: string[];
    pinnedBookIds?: string[];
    isPublic?: boolean;
    showActivity?: boolean;
    showNotes?: boolean;
    showAnnualGoal?: boolean;
  }) => Promise<void>;
  onUploadMedia: (kind: 'avatar' | 'banner', file: File) => Promise<string | null>;
  onOpenPublicProfile: (username: string) => void;
  onLoadConnections: (userIdOrUsername: string, kind: 'followers' | 'following') => Promise<SocialUser[]>;
  bugReports: BugReport[];
  onOpenBugModal: () => void;
  onDeleteBugReport: (reportId: string) => Promise<void>;
}

export function ProfileScreen({
  profile,
  books,
  notes,
  recentActivity,
  theme,
  onToggleTheme,
  onSignOut,
  onUpdateGoals,
  onUpdateProfile,
  onUploadMedia,
  onOpenPublicProfile,
  onLoadConnections,
  bugReports,
  onOpenBugModal,
  onDeleteBugReport,
}: ProfileScreenProps) {
  const [annualGoal, setAnnualGoal] = useState(String(profile.annualGoal));
  const [dailyPages, setDailyPages] = useState(String(profile.dailyPagesGoal));
  const [isGoalPublic, setIsGoalPublic] = useState(profile.showAnnualGoal);
  const [savingGoals, setSavingGoals] = useState(false);
  const [goalsSaved, setGoalsSaved] = useState(false);
  const [goalsError, setGoalsError] = useState<string | null>(null);

  const [editingProfile, setEditingProfile] = useState(false);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [location, setLocation] = useState(profile.location);
  const [accentColor, setAccentColor] = useState(profile.accentColor || DEFAULT_ACCENT_COLOR);
  const [favoriteGenres, setFavoriteGenres] = useState<string[]>(profile.favoriteGenres);
  const [pinnedBookIds, setPinnedBookIds] = useState<string[]>(profile.pinnedBookIds);
  const [isPublic, setIsPublic] = useState(profile.isPublic);
  const [showActivity, setShowActivity] = useState(profile.showActivity);
  const [showNotes, setShowNotes] = useState(profile.showNotes);
  const [showAnnualGoal, setShowAnnualGoal] = useState(profile.showAnnualGoal);

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingCustomization, setSavingCustomization] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const [mediaModalMode, setMediaModalMode] = useState<'avatar' | 'banner' | null>(null);
  const [connectionsModal, setConnectionsModal] = useState<'followers' | 'following' | null>(null);
  const [connectionsList, setConnectionsList] = useState<SocialUser[]>([]);
  const [connectionsLoading, setConnectionsLoading] = useState(false);

  useEffect(() => {
    setAnnualGoal(String(profile.annualGoal));
    setDailyPages(String(profile.dailyPagesGoal));
    setIsGoalPublic(profile.showAnnualGoal);
  }, [profile.annualGoal, profile.dailyPagesGoal, profile.showAnnualGoal]);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setBio(profile.bio);
    setLocation(profile.location);
    setAccentColor(profile.accentColor || DEFAULT_ACCENT_COLOR);
    setFavoriteGenres(profile.favoriteGenres);
    setPinnedBookIds(profile.pinnedBookIds);
    setIsPublic(profile.isPublic);
    setShowActivity(profile.showActivity);
    setShowNotes(profile.showNotes);
    setShowAnnualGoal(profile.showAnnualGoal);
  }, [
    profile.accentColor,
    profile.bio,
    profile.displayName,
    profile.favoriteGenres,
    profile.isPublic,
    profile.location,
    profile.pinnedBookIds,
    profile.showActivity,
    profile.showAnnualGoal,
    profile.showNotes,
  ]);

  const bannerSrc = resolveBannerSrc(profile.bannerUrl);
  const activeAccent = accentColor || DEFAULT_ACCENT_COLOR;

  const openConnections = async (kind: 'followers' | 'following') => {
    setConnectionsModal(kind);
    setConnectionsLoading(true);
    try {
      const list = await onLoadConnections(profile.id, kind);
      setConnectionsList(list);
    } catch {
      setConnectionsList([]);
    } finally {
      setConnectionsLoading(false);
    }
  };

  const handleGoalsSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavingGoals(true);
    setGoalsSaved(false);
    setGoalsError(null);
    try {
      await onUpdateGoals({
        annualGoal: Number(annualGoal) || 24,
        dailyPagesGoal: Number(dailyPages) || 25,
        isPublic: isGoalPublic,
      });
      await onUpdateProfile({ showAnnualGoal: isGoalPublic });
      setGoalsSaved(true);
    } catch (err) {
      setGoalsError(err instanceof Error ? err.message : 'Não foi possível salvar as metas.');
    } finally {
      setSavingGoals(false);
    }
  };

  const handleProfileSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileNotice(null);
    try {
      await onUpdateProfile({ displayName, bio, location });
      setEditingProfile(false);
      setProfileNotice('Dados básicos atualizados.');
    } catch (err) {
      setProfileNotice(err instanceof Error ? err.message : 'Falha ao atualizar perfil.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveCustomization = async (e: FormEvent) => {
    e.preventDefault();
    setSavingCustomization(true);
    setProfileNotice(null);
    try {
      await onUpdateProfile({
        accentColor: activeAccent,
        favoriteGenres,
        pinnedBookIds,
        isPublic,
        showActivity,
        showNotes,
        showAnnualGoal,
      });
      setProfileNotice('Customização e privacidade salvas no banco.');
    } catch (err) {
      setProfileNotice(err instanceof Error ? err.message : 'Falha ao salvar customização.');
    } finally {
      setSavingCustomization(false);
    }
  };

  const toggleGenre = (genre: string) => {
    setFavoriteGenres((prev) => {
      if (prev.includes(genre)) return prev.filter((g) => g !== genre);
      if (prev.length >= 5) return prev;
      return [...prev, genre];
    });
  };

  const togglePinnedBook = (bookId: string) => {
    setPinnedBookIds((prev) => {
      if (prev.includes(bookId)) return prev.filter((id) => id !== bookId);
      if (prev.length >= 4) return prev;
      return [...prev, bookId];
    });
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Visual Profile Header Card with Banner + Avatar + Public Profile shortcut */}
      <section className="rounded-2xl overflow-hidden bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
        <div
          className="relative h-36 sm:h-44 w-full"
          style={{
            backgroundColor: activeAccent,
            backgroundImage: bannerSrc ? `url(${bannerSrc})` : undefined,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        >
          <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent" />
          <div className="absolute top-3 right-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMediaModalMode('banner')}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/55 hover:bg-black/70 text-white text-[12px] font-semibold backdrop-blur-xs transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                wallpaper
              </span>
              <span>Alterar banner</span>
            </button>
          </div>
        </div>

        <div className="px-4 sm:px-6 pb-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 relative z-10">
            <div className="flex items-end gap-4 min-w-0">
              <div className="relative shrink-0">
                <UserAvatar
                  name={profile.displayName}
                  avatarUrl={profile.avatarUrl}
                  accentColor={activeAccent}
                  size="xl"
                  className="shadow-md"
                />
                <button
                  type="button"
                  onClick={() => setMediaModalMode('avatar')}
                  aria-label="Alterar avatar"
                  title="Alterar avatar"
                  className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary border-2 border-light-surface dark:border-dark-surface inline-flex items-center justify-center shadow-sm hover:opacity-90"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    edit
                  </span>
                </button>
              </div>

              <div className="min-w-0 pb-1">
                <h2 className="font-headline text-[22px] sm:text-[26px] leading-tight font-semibold truncate">
                  {profile.displayName}
                </h2>
                <p
                  className="font-mono text-[13px] truncate font-medium"
                  style={{ color: activeAccent }}
                >
                  @{profile.username}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenPublicProfile(profile.username)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-[13px] font-semibold hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  open_in_new
                </span>
                <span>Ver meu perfil público</span>
              </button>
              <button
                type="button"
                onClick={() => setEditingProfile((v) => !v)}
                className="min-h-[40px] px-3.5 py-2 rounded-lg text-white text-[13px] font-semibold hover:opacity-90"
                style={{ backgroundColor: activeAccent }}
              >
                {editingProfile ? 'Fechar edição' : 'Editar dados'}
              </button>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void handleSignOut()}
                className="min-h-[40px] px-3.5 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-semibold hover:bg-light-surface-container dark:hover:bg-dark-surface-container disabled:opacity-50"
              >
                {signingOut ? 'Saindo...' : 'Sair'}
              </button>
            </div>
          </div>

          {/* Bio, location, favorite genres & clickable counters */}
          <div className="mt-4 flex flex-col gap-2.5">
            {profile.bio && !editingProfile && (
              <p className="font-body text-[14px] leading-5 text-light-on-surface dark:text-dark-on-surface">
                {profile.bio}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {profile.location && <span>{profile.location}</span>}
              {profile.email && <span>{profile.email}</span>}
              <span className="inline-flex items-center gap-1">
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  {profile.isPublic ? 'public' : 'lock'}
                </span>
                {profile.isPublic ? 'Perfil público' : 'Restrito a seguidores'}
              </span>
            </div>

            {favoriteGenres.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {favoriteGenres.map((genre) => (
                  <span
                    key={genre}
                    style={{ borderColor: `${activeAccent}55`, color: activeAccent }}
                    className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border bg-light-surface dark:bg-dark-surface"
                  >
                    {genre}
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-5 pt-2 text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              <button
                type="button"
                onClick={() => void openConnections('followers')}
                className="hover:underline"
              >
                <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {profile.followersCount}
                </strong>{' '}
                {profile.followersCount === 1 ? 'seguidor' : 'seguidores'}
              </button>
              <button
                type="button"
                onClick={() => void openConnections('following')}
                className="hover:underline"
              >
                <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {profile.followingCount}
                </strong>{' '}
                seguindo
              </button>
              <span>
                <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {books.length}
                </strong>{' '}
                livros na estante
              </span>
              <span>
                <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {notes.length}
                </strong>{' '}
                notas
              </span>
            </div>

            {profileNotice && (
              <p role="status" className="text-[13px] font-medium text-light-primary dark:text-dark-primary pt-1">
                {profileNotice}
              </p>
            )}

            {editingProfile && (
              <form onSubmit={handleProfileSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                <div className="flex flex-col gap-1">
                  <label htmlFor="profile-name" className="text-[12px] font-medium">
                    Nome de exibição
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    maxLength={VALIDATION_LIMITS.DISPLAY_NAME_MAX}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="min-h-[42px] px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
                    required
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="profile-location" className="text-[12px] font-medium">
                    Localização
                  </label>
                  <input
                    id="profile-location"
                    type="text"
                    maxLength={VALIDATION_LIMITS.LOCATION_MAX}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Cidade, Estado"
                    className="min-h-[42px] px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
                  />
                </div>
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <label htmlFor="profile-bio" className="text-[12px] font-medium">
                    Bio
                  </label>
                  <textarea
                    id="profile-bio"
                    rows={2}
                    maxLength={VALIDATION_LIMITS.BIO_MAX}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Conte um pouco sobre suas leituras..."
                    className="px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
                  />
                </div>
                <div className="sm:col-span-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingProfile(false)}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-semibold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="min-h-[40px] px-4 py-1.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[13px] font-semibold"
                  >
                    {savingProfile ? 'Salvando...' : 'Salvar dados'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left column: Visual identity, Literary Showcase & Privacy */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          <form
            onSubmit={handleSaveCustomization}
            className="p-4 sm:p-5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-5"
          >
            <div>
              <h2 className="font-headline text-[20px] font-semibold">
                Identidade literária & Privacidade
              </h2>
              <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Escolha sua paleta de destaque, fixe até 4 livros na vitrine e defina o que outros leitores podem ver.
              </p>
            </div>

            {/* Accent Color Picker */}
            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold">Cor de destaque</span>
              <div className="flex flex-wrap gap-2.5">
                {ACCENT_PALETTES.map((palette) => {
                  const selected = activeAccent.toUpperCase() === palette.hex.toUpperCase();
                  return (
                    <button
                      key={palette.hex}
                      type="button"
                      onClick={() => setAccentColor(palette.hex)}
                      aria-pressed={selected}
                      className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-[12px] font-medium transition-all ${
                        selected
                          ? 'border-light-on-surface dark:border-dark-on-surface bg-light-surface dark:bg-dark-surface shadow-xs'
                          : 'border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full shrink-0 border border-black/15"
                        style={{ backgroundColor: palette.hex }}
                        aria-hidden="true"
                      />
                      <span>{palette.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Favorite Genres (up to 5) */}
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[13px] font-semibold">Gêneros favoritos</span>
                <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {favoriteGenres.length}/5
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {FAVORITE_GENRE_OPTIONS.map((genre) => {
                  const selected = favoriteGenres.includes(genre);
                  const disabled = !selected && favoriteGenres.length >= 5;
                  return (
                    <button
                      key={genre}
                      type="button"
                      disabled={disabled}
                      onClick={() => toggleGenre(genre)}
                      style={selected ? { backgroundColor: activeAccent, borderColor: activeAccent } : undefined}
                      className={`px-3 py-1.5 rounded-full text-[12px] font-medium border transition-colors disabled:opacity-40 ${
                        selected
                          ? 'text-white'
                          : 'bg-light-surface dark:bg-dark-surface border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                      }`}
                    >
                      {genre}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pinned Books Showcase (up to 4) */}
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[13px] font-semibold">Estante em destaque (livros fixados)</span>
                <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {pinnedBookIds.length}/4
                </span>
              </div>
              {books.length === 0 ? (
                <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Adicione livros à sua biblioteca para fixar até 4 favoritos no topo do seu perfil público.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                  {books.map((book) => {
                    const pinned = pinnedBookIds.includes(book.id);
                    const disabled = !pinned && pinnedBookIds.length >= 4;
                    return (
                      <button
                        key={book.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => togglePinnedBook(book.id)}
                        style={pinned ? { borderColor: activeAccent } : undefined}
                        className={`p-2 rounded-lg border text-left flex items-center gap-2.5 transition-colors disabled:opacity-45 ${
                          pinned
                            ? 'bg-light-surface dark:bg-dark-surface border-2'
                            : 'border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                        }`}
                      >
                        <BookCover
                          title={book.title}
                          author={book.author}
                          coverUrl={book.coverUrl}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[12px] font-semibold truncate">{book.title}</p>
                          <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                            {book.author}
                          </p>
                        </div>
                        <span
                          className="material-symbols-outlined text-[18px] shrink-0"
                          style={pinned ? { color: activeAccent } : undefined}
                          aria-hidden="true"
                        >
                          {pinned ? 'keep' : 'add'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Granular Privacy Toggles */}
            <div className="flex flex-col gap-2.5 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <span className="text-[13px] font-semibold">Controles de privacidade</span>
              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <p className="text-[13px] font-medium">Perfil público</p>
                  <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Quando desativado, apenas quem segue você vê sua estante, atividades e notas.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-light-primary dark:accent-dark-primary shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <p className="text-[13px] font-medium">Exibir atividade e leitura atual</p>
                  <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Mostra o bloco &ldquo;Lendo agora&rdquo; e seu ritmo de leitura no perfil público.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={showActivity}
                  onChange={(e) => setShowActivity(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-light-primary dark:accent-dark-primary shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <p className="text-[13px] font-medium">Exibir notas públicas</p>
                  <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Permite exibir a aba de citações e reflexões compartilhadas no seu perfil.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={showNotes}
                  onChange={(e) => setShowNotes(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-light-primary dark:accent-dark-primary shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <p className="text-[13px] font-medium">Exibir meta anual de leitura</p>
                  <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Mostra o progresso da sua meta de {profile.annualGoalYear} para visitantes.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={showAnnualGoal}
                  onChange={(e) => {
                    setShowAnnualGoal(e.target.checked);
                    setIsGoalPublic(e.target.checked);
                  }}
                  className="mt-1 w-4 h-4 accent-light-primary dark:accent-dark-primary shrink-0"
                />
              </label>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={savingCustomization}
                style={{ backgroundColor: activeAccent }}
                className="min-h-[42px] px-5 py-2 rounded-lg text-white text-[13px] font-semibold hover:opacity-90 disabled:opacity-50"
              >
                {savingCustomization ? 'Salvando...' : 'Salvar customização'}
              </button>
            </div>
          </form>

          {/* Goals Form */}
          <section className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-4">
            <div>
              <h2 className="font-headline text-[20px] font-semibold">Metas de leitura</h2>
              <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Personalize seu ritmo anual e diário para {profile.annualGoalYear}.
              </p>
            </div>

            <form onSubmit={handleGoalsSubmit} className="flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="goal-annual" className="text-[12px] font-medium">
                    Meta {profile.annualGoalYear} (livros)
                  </label>
                  <input
                    id="goal-annual"
                    type="number"
                    min={VALIDATION_LIMITS.ANNUAL_GOAL_MIN}
                    max={VALIDATION_LIMITS.ANNUAL_GOAL_MAX}
                    value={annualGoal}
                    onChange={(e) => setAnnualGoal(e.target.value)}
                    className="min-h-[44px] px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-[14px] font-mono tabular-nums"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[12px] font-medium">
                    Concluídos ({profile.annualGoalYear})
                  </span>
                  <div className="min-h-[44px] px-3 py-2 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-[14px] font-mono tabular-nums flex items-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {profile.completedBooksYear}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="goal-daily" className="text-[12px] font-medium">
                    Páginas por dia
                  </label>
                  <input
                    id="goal-daily"
                    type="number"
                    min={VALIDATION_LIMITS.DAILY_GOAL_MIN}
                    max={VALIDATION_LIMITS.DAILY_GOAL_MAX}
                    value={dailyPages}
                    onChange={(e) => setDailyPages(e.target.value)}
                    className="min-h-[44px] px-3 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-[14px] font-mono tabular-nums"
                  />
                </div>
              </div>

              {goalsError && (
                <p role="alert" className="text-[13px] text-light-error dark:text-dark-error">
                  {goalsError}
                </p>
              )}

              <div className="flex items-center justify-between gap-3 pt-1">
                {goalsSaved ? (
                  <span className="text-[13px] font-medium text-light-primary dark:text-dark-primary">
                    Metas salvas na API
                  </span>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  disabled={savingGoals}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[13px] font-semibold"
                >
                  {savingGoals ? 'Salvando...' : 'Salvar metas'}
                </button>
              </div>
            </form>
          </section>
        </div>

        {/* Right column: Summary stats + Theme + Recent Sessions */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <section className="grid grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Livros
              </p>
              <p className="font-mono text-[22px] font-medium tabular-nums mt-1">{books.length}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Páginas
              </p>
              <p className="font-mono text-[22px] font-medium tabular-nums mt-1">
                {profile.pagesReadYear}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Notas
              </p>
              <p className="font-mono text-[22px] font-medium tabular-nums mt-1">{notes.length}</p>
            </div>
          </section>

          {/* Appearance row */}
          <section className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-3">
            <div>
              <h3 className="font-title text-[16px] font-semibold">Aparência</h3>
              <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Tema atual: {theme === 'dark' ? 'Escuro' : 'Claro'}
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container text-[13px] font-semibold"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {theme === 'dark' ? 'light_mode' : 'dark_mode'}
              </span>
              <span>{theme === 'dark' ? 'Usar claro' : 'Usar escuro'}</span>
            </button>
          </section>

          {/* Reading Sessions & Diary Log */}
          <section className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-headline text-[20px] font-semibold">Atividade recente</h2>
              <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {profile.currentStreakDays} dias seguidos
              </span>
            </div>

            {recentActivity.length === 0 ? (
              <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Nenhuma leitura ou sessão registrada ainda. Clique em “Continuar leitura” ou “Registrar leitura” para iniciar seu diário.
              </p>
            ) : (
              <div className="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
                {recentActivity.slice(0, 8).map((item) => (
                  <div
                    key={item.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-title text-[14px] font-semibold truncate">
                        {item.bookTitle}
                      </p>
                      <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {item.source === 'log'
                          ? `Diário · ${formatDatePtBr(item.updatedAt, 'Recentemente')}`
                          : `p. ${item.currentPage} de ${item.totalPages}`}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      {item.source === 'log' && item.rating ? (
                        <p className="font-mono text-[13px] font-medium text-light-primary dark:text-dark-primary tabular-nums">
                          {Number(item.rating ?? 0).toFixed(1)} ★
                        </p>
                      ) : (
                        <p className="font-mono text-[13px] font-medium text-light-primary dark:text-dark-primary tabular-nums">
                          {item.totalPages > 0
                            ? `${Math.min(100, Math.floor((item.currentPage / item.totalPages) * 100))}%`
                            : '0%'}
                        </p>
                      )}
                      <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {formatDatePtBr(item.updatedAt, 'Recentemente')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Bug Reports & Support */}
          <section className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-[20px] font-semibold">Reportes de bug</h2>
                <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Acompanhe os problemas que você enviou.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenBugModal}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[12px] font-semibold hover:opacity-90 shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  bug_report
                </span>
                <span>Reportar</span>
              </button>
            </div>

            {bugReports.length === 0 ? (
              <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Você ainda não reportou nenhum bug.
              </p>
            ) : (
              <div className="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
                {bugReports.slice(0, 6).map((report) => {
                  const statusLabel =
                    report.status === 'resolved'
                      ? 'Resolvido'
                      : report.status === 'in_progress'
                        ? 'Em análise'
                        : report.status === 'closed'
                          ? 'Encerrado'
                          : 'Aberto';
                  const severityLabel =
                    report.severity === 'critical'
                      ? 'Crítica'
                      : report.severity === 'high'
                        ? 'Alta'
                        : report.severity === 'low'
                          ? 'Baixa'
                          : 'Média';
                  return (
                    <div key={report.id} className="py-2.5 first:pt-0 last:pb-0 flex flex-col gap-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-title text-[14px] font-semibold truncate">
                            {report.title}
                          </p>
                          <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            {severityLabel} · {report.screenName || report.category} ·{' '}
                            {formatDatePtBr(report.createdAt, 'Recentemente')}
                          </p>
                        </div>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container shrink-0">
                          {statusLabel}
                        </span>
                      </div>
                      <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
                        {report.description}
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        {report.screenshotUrl ? (
                          <a
                            href={report.screenshotUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] font-semibold text-light-primary dark:text-dark-primary hover:underline"
                          >
                            Ver captura anexada
                          </a>
                        ) : (
                          <span />
                        )}
                        <button
                          type="button"
                          onClick={() => void onDeleteBugReport(report.id)}
                          className="text-[11px] font-medium text-light-error dark:text-dark-error hover:underline"
                        >
                          Remover
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Avatar / Banner Picker Modal */}
      {mediaModalMode && (
        <AvatarPickerModal
          mode={mediaModalMode}
          currentValue={mediaModalMode === 'avatar' ? profile.avatarUrl : profile.bannerUrl}
          accentColor={activeAccent}
          onClose={() => setMediaModalMode(null)}
          onSelectPreset={async (presetId) => {
            if (mediaModalMode === 'avatar') {
              await onUpdateProfile({ avatarUrl: presetId });
            } else {
              await onUpdateProfile({ bannerUrl: presetId });
            }
          }}
          onUploadFile={async (file) => {
            await onUploadMedia(mediaModalMode, file);
          }}
          onRemove={async () => {
            if (mediaModalMode === 'avatar') {
              await onUpdateProfile({ avatarUrl: null });
            } else {
              await onUpdateProfile({ bannerUrl: null });
            }
          }}
        />
      )}

      {/* Followers / Following Modal */}
      {connectionsModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="connections-modal-title"
        >
          <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3">
              <h2 id="connections-modal-title" className="font-headline text-[20px] font-semibold">
                {connectionsModal === 'followers' ? 'Seguidores' : 'Seguindo'}
              </h2>
              <button
                type="button"
                onClick={() => setConnectionsModal(null)}
                aria-label="Fechar"
                className="w-9 h-9 inline-flex items-center justify-center rounded-full hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {connectionsLoading ? (
              <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Carregando...
              </p>
            ) : connectionsList.length === 0 ? (
              <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {connectionsModal === 'followers'
                  ? 'Nenhum seguidor ainda.'
                  : 'Você ainda não segue outros leitores.'}
              </p>
            ) : (
              <div className="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
                {connectionsList.map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => {
                      setConnectionsModal(null);
                      onOpenPublicProfile(person.username);
                    }}
                    className="w-full py-2.5 flex items-center gap-3 text-left hover:bg-light-surface-container/60 dark:hover:bg-dark-surface-container/60 rounded-lg px-2 transition-colors"
                  >
                    <UserAvatar
                      name={person.displayName || person.username}
                      avatarUrl={person.avatarUrl}
                      accentColor={person.accentColor}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-semibold truncate">
                        {person.displayName || person.username}
                      </p>
                      <p className="font-mono text-[12px] text-light-primary dark:text-dark-primary truncate">
                        @{person.username}
                      </p>
                    </div>
                    <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      chevron_right
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

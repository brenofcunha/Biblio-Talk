import { useEffect, useState, type FormEvent } from 'react';
import { formatDatePtBr } from '../lib/date';
import { VALIDATION_LIMITS } from '../lib/validation';
import type {
  BookItem,
  ReadingNoteItem,
  SessionSummaryItem,
  UserProfileView,
} from '../types/biblio';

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
    displayName: string;
    bio: string;
    location: string;
  }) => Promise<void>;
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
}: ProfileScreenProps) {
  const [annualGoal, setAnnualGoal] = useState(String(profile.annualGoal));
  const [dailyPages, setDailyPages] = useState(String(profile.dailyPagesGoal));
  const [isGoalPublic, setIsGoalPublic] = useState(profile.annualGoalPublic);
  const [savingGoals, setSavingGoals] = useState(false);
  const [goalsSaved, setGoalsSaved] = useState(false);
  const [goalsError, setGoalsError] = useState<string | null>(null);

  const [editingProfile, setEditingProfile] = useState(false);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [location, setLocation] = useState(profile.location);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setAnnualGoal(String(profile.annualGoal));
    setDailyPages(String(profile.dailyPagesGoal));
    setIsGoalPublic(profile.annualGoalPublic);
  }, [profile.annualGoal, profile.annualGoalPublic, profile.dailyPagesGoal]);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setBio(profile.bio);
    setLocation(profile.location);
  }, [profile.bio, profile.displayName, profile.location]);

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
      setProfileNotice('Perfil atualizado com sucesso.');
    } catch (err) {
      setProfileNotice(err instanceof Error ? err.message : 'Falha ao atualizar perfil.');
    } finally {
      setSavingProfile(false);
    }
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left column: Account + Goals */}
      <div className="lg:col-span-6 flex flex-col gap-5">
        {/* Account Card */}
        <section className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex flex-col gap-1">
              <h2 className="font-headline text-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                {profile.displayName}
              </h2>
              <p className="font-mono text-[12px] text-light-primary dark:text-dark-primary truncate">
                @{profile.username}
              </p>
              {profile.email && (
                <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {profile.email}
                </p>
              )}
              {profile.bio && !editingProfile && (
                <p className="font-body text-[13px] leading-5 text-light-on-surface dark:text-dark-on-surface pt-1">
                  {profile.bio}
                </p>
              )}
              {profile.location && !editingProfile && (
                <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {profile.location}
                </p>
              )}
              {!editingProfile && (
                <div className="flex items-center gap-4 pt-2 text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  <span>
                    <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                      {profile.followersCount}
                    </strong>{' '}
                    {profile.followersCount === 1 ? 'seguidor' : 'seguidores'}
                  </span>
                  <span>
                    <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                      {profile.followingCount}
                    </strong>{' '}
                    seguindo
                  </span>
                </div>
              )}
            </div>
            <span
              className="material-symbols-outlined text-[28px] text-light-primary dark:text-dark-primary shrink-0"
              aria-hidden="true"
            >
              verified_user
            </span>
          </div>

          {profileNotice && (
            <p role="status" className="text-[13px] text-light-primary dark:text-dark-primary">
              {profileNotice}
            </p>
          )}

          {editingProfile ? (
            <form onSubmit={handleProfileSubmit} className="flex flex-col gap-3 pt-1">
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
              <div className="flex items-center justify-end gap-2">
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
                  {savingProfile ? 'Salvando...' : 'Salvar perfil'}
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setEditingProfile(true)}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[14px] font-semibold hover:opacity-90"
              >
                Editar perfil
              </button>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void handleSignOut()}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-[14px] font-semibold hover:bg-light-surface-container dark:hover:bg-dark-surface-container disabled:opacity-50"
              >
                {signingOut ? 'Saindo...' : 'Sair da conta'}
              </button>
            </div>
          )}
        </section>

        {/* Goals Form */}
        <section className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-[20px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Metas de leitura
            </h2>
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

            <label className="inline-flex items-center gap-2 text-[13px] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isGoalPublic}
                onChange={(e) => setIsGoalPublic(e.target.checked)}
                className="accent-light-primary dark:accent-dark-primary"
              />
              <span>Exibir minha meta anual publicamente no perfil</span>
            </label>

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
                className="min-h-[44px] px-4 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[14px] font-semibold"
              >
                {savingGoals ? 'Salvando...' : 'Salvar metas'}
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Right column: Summary stats + Theme + Recent Sessions */}
      <div className="lg:col-span-6 flex flex-col gap-5">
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
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container text-[13px] font-semibold"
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
      </div>
    </div>
  );
}

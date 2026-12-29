import { useEffect, useState, type FormEvent } from 'react';
import {
  login,
  register,
  requestEmailVerification,
  requestPasswordReset,
  resetPassword,
  saveToken,
  verifyEmail,
  type User,
} from '../services/api';
import { trackUsageEvent } from '../services/telemetry';
import type { AuthMode } from '../types/biblio';

interface AuthScreenProps {
  initialMode?: AuthMode;
  actionToken?: string;
  initialNotice?: string;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onAuthenticated: (user: User) => void;
}

export function AuthScreen({
  initialMode = 'login',
  actionToken = '',
  initialNotice = '',
  theme,
  onToggleTheme,
  onAuthenticated,
}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(initialNotice);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (initialNotice) {
      setNotice(initialNotice);
    }
  }, [initialNotice]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setNotice('');
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');

    if (mode === 'login' || mode === 'register' || mode === 'reset') {
      const passwordBytes = new TextEncoder().encode(password).length;
      if (passwordBytes > 72 || (mode !== 'login' && Array.from(password).length < 8)) {
        setError(
          mode === 'login'
            ? 'A senha excede o limite aceito.'
            : 'Use uma senha com pelo menos 8 caracteres e até 72 bytes.',
        );
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const result = await login(email.trim(), password);
        saveToken(result.token);
        trackUsageEvent({
          event_name: 'auth_login',
          screen: 'auth',
          user_id: result.user.id,
        });
        onAuthenticated(result.user);
      } else if (mode === 'register') {
        const result = await register(username.trim(), email.trim(), password);
        trackUsageEvent({
          event_name: 'auth_register',
          screen: 'auth',
          user_id: result.user.id,
        });
        setNotice(
          result.emailSent
            ? 'Conta criada! Confira seu e-mail e confirme o endereço antes de entrar.'
            : 'Conta criada, mas o e-mail de confirmação não foi enviado. Solicite um novo envio.',
        );
        setMode(result.emailSent ? 'login' : 'verifyRequest');
      } else if (mode === 'forgot') {
        await requestPasswordReset(email.trim());
        setNotice('Se o e-mail estiver cadastrado, enviaremos um link para redefinir a senha.');
      } else if (mode === 'verifyRequest') {
        await requestEmailVerification(email.trim());
        setNotice('Se a conta puder ser confirmada, enviaremos um novo link de verificação.');
      } else if (mode === 'reset') {
        await resetPassword(actionToken, password);
        setNotice('Senha redefinida com sucesso. Entre com sua nova senha.');
        setMode('login');
        window.history.replaceState(null, '', window.location.pathname);
      } else {
        await verifyEmail(actionToken);
        setNotice('E-mail confirmado com sucesso! Você já pode entrar.');
        setMode('login');
        window.history.replaceState(null, '', window.location.pathname);
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Não foi possível concluir a autenticação.',
      );
    } finally {
      setLoading(false);
    }
  };

  const titleByMode: Record<AuthMode, string> = {
    login: 'Entre no seu diário',
    register: 'Crie sua conta',
    forgot: 'Redefinir senha',
    reset: 'Escolha uma nova senha',
    verify: 'Confirmar e-mail',
    verifyRequest: 'Reenviar confirmação',
  };

  const subtitleByMode: Record<AuthMode, string> = {
    login: 'Acompanhe suas leituras em andamento, estantes, metas anuais e anotações.',
    register: 'Comece gratuitamente seu caderno literário no Biblio-Talk.',
    forgot: 'Informe seu e-mail para receber o link de redefinição.',
    reset: 'Defina uma nova senha para voltar ao seu diário literário.',
    verify: 'Clique abaixo para concluir a confirmação do seu endereço de e-mail.',
    verifyRequest: 'Informe seu e-mail para receber um novo link de verificação.',
  };

  const buttonLabelByMode: Record<AuthMode, string> = {
    login: 'Entrar',
    register: 'Criar conta',
    forgot: 'Enviar link de redefinição',
    reset: 'Salvar nova senha',
    verify: 'Confirmar e-mail',
    verifyRequest: 'Reenviar link',
  };

  return (
    <div className="min-h-screen w-full bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface flex flex-col">
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-8 py-5 flex items-center justify-between">
        <span className="font-headline text-[26px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
          Biblio-Talk
        </span>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Alternar tema claro e escuro"
          className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-[13px] font-medium hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {theme === 'dark' ? 'light_mode' : 'dark_mode'}
          </span>
          <span className="hidden sm:inline">
            {theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
          </span>
        </button>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <section className="lg:col-span-6 flex flex-col gap-5">
          <span className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container text-[12px] font-semibold">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              menu_book
            </span>
            Diário Literário
          </span>
          <h1 className="font-headline text-[36px] sm:text-[44px] leading-[1.12] font-semibold tracking-[-0.3px]">
            Todo livro deixa uma marca.
          </h1>
          <p className="font-body text-[15px] leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
            Organize sua estante, registre páginas lidas por sessão, guarde citações e descubra o que outros leitores estão lendo agora.
          </p>
          <blockquote className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant max-w-md">
            <p className="font-headline italic text-[17px] leading-6 text-light-on-surface dark:text-dark-on-surface">
              “A leitura é uma forma de estar em muitos lugares sem deixar de estar em si.”
            </p>
            <footer className="mt-2 font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              — Ana Martins Marques
            </footer>
          </blockquote>
        </section>

        <section className="lg:col-span-6">
          <div className="w-full max-w-md mx-auto p-6 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 className="font-headline text-[26px] leading-[32px] font-semibold">
                {titleByMode[mode]}
              </h2>
              <p className="font-body text-[13px] leading-5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {subtitleByMode[mode]}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
              {mode === 'register' && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="auth-username" className="text-[13px] font-medium">
                    Nome de usuário
                  </label>
                  <input
                    id="auth-username"
                    type="text"
                    required
                    minLength={3}
                    maxLength={30}
                    pattern="[A-Za-z0-9_]{3,30}"
                    title="Use de 3 a 30 letras, números ou _."
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="ex: leitor_literario"
                    className="min-h-[44px] px-3.5 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                  />
                </div>
              )}

              {(mode === 'login' ||
                mode === 'register' ||
                mode === 'forgot' ||
                mode === 'verifyRequest') && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="auth-email" className="text-[13px] font-medium">
                    E-mail
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@exemplo.com"
                    className="min-h-[44px] px-3.5 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                  />
                </div>
              )}

              {(mode === 'login' || mode === 'register' || mode === 'reset') && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="auth-password" className="text-[13px] font-medium">
                    {mode === 'reset' ? 'Nova senha' : 'Senha'}
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="min-h-[44px] px-3.5 py-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                  />
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container text-[13px] flex flex-col gap-2"
                >
                  <span>{error}</span>
                  {(mode === 'login' || mode === 'verify') &&
                    /confirm|verif|expir|token/i.test(error) && (
                      <button
                        type="button"
                        onClick={() => switchMode('verifyRequest')}
                        className="self-start text-[12px] font-semibold underline hover:opacity-80"
                      >
                        Reenviar link de confirmação
                      </button>
                    )}
                </div>
              )}

              {notice && (
                <div
                  role="status"
                  className="p-3 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container text-[13px]"
                >
                  {notice}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[14px] font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity mt-1"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {mode === 'login' ? 'login' : mode === 'register' ? 'person_add' : 'mail'}
                </span>
                <span>{loading ? 'Aguarde...' : buttonLabelByMode[mode]}</span>
              </button>
            </form>

            <div className="pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-2 text-center text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {mode === 'login' ? (
                <>
                  <p>
                    Ainda não tem uma conta?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="font-semibold text-light-primary dark:text-dark-primary hover:underline"
                    >
                      Cadastre-se
                    </button>
                  </p>
                  <p className="flex items-center justify-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="hover:underline"
                    >
                      Esqueci minha senha
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => switchMode('verifyRequest')}
                      className="hover:underline"
                    >
                      Reenviar confirmação
                    </button>
                  </p>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-semibold text-light-primary dark:text-dark-primary hover:underline"
                >
                  Voltar para entrar
                </button>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

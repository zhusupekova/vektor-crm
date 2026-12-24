import { ArrowRight, Database, FolderKanban, Lock, ShieldCheck, Users } from 'lucide-react';
import { useState } from 'react';
import { signInWithGoogle } from '../lib/firebase.ts';

interface AuthLandingProps {
  externalError?: string | null;
}

export function AuthLanding({ externalError }: AuthLandingProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') {
        setError('Окно входа было закрыто до завершения авторизации.');
      } else if (code === 'auth/popup-blocked') {
        setError('Браузер заблокировал всплывающее окно. Разрешите pop-up и повторите попытку.');
      } else {
        setError('Не удалось выполнить вход через Google. Попробуйте ещё раз.');
      }
    } finally {
      setLoading(false);
    }
  };

  const displayError = error || externalError;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Vektor
          </span>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#modules" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Модули
            </a>
            <a href="#architecture" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Схема БД
            </a>
            <a href="#security" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              RBAC и доступ
            </a>
          </nav>

          <button
            type="button"
            onClick={handleLogin}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {loading ? 'Подключение...' : 'Войти через Google'}
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 py-12 lg:py-16">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-7">
            <p className="text-xs font-medium text-slate-500">
              Мини-CRM и трекер проектов для команд · PostgreSQL + Drizzle + RBAC
            </p>
            <h1
              className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-[42px] lg:leading-[1.12]"
              style={{ textWrap: 'balance' }}
            >
              Единое рабочее пространство для клиентских сделок, проектов и задач команды
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600">
              Сервис объединяет учёт B2B-клиентов, управление проектными бюджетами и контроль исполнения
              задач с проверкой ролей на сервере, сквозной Zod-валидацией и реляционной базой данных.
            </p>

            {displayError && (
              <div
                role="alert"
                className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                {displayError}
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={handleLogin}
                disabled={loading}
                className="inline-flex h-11 items-center gap-2.5 rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <span>{loading ? 'Авторизация...' : 'Войти в рабочую панель'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <span className="text-xs text-slate-500">
                Первый вход автоматически назначает роль администратора и инициализирует демо-данные
              </span>
            </div>
          </div>

          <div
            id="modules"
            className="lg:col-span-5 rounded-xl border border-slate-200 bg-white divide-y divide-slate-200"
          >
            <div className="p-5 flex items-start gap-3.5">
              <Database className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Реляционная схема PostgreSQL
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Нормализованные таблицы <span className="font-mono">users</span>,{' '}
                  <span className="font-mono">clients</span>,{' '}
                  <span className="font-mono">projects</span>,{' '}
                  <span className="font-mono">tasks</span> и{' '}
                  <span className="font-mono">activity_logs</span> с внешними ключами и B-tree индексами.
                </p>
              </div>
            </div>

            <div id="security" className="p-5 flex items-start gap-3.5">
              <ShieldCheck className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  JWT-аутентификация и RBAC
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Серверная верификация OAuth-токенов на каждом API-запросе и строгое разделение прав
                  между ролями «Администратор» и «Участник».
                </p>
              </div>
            </div>

            <div id="architecture" className="p-5 flex items-start gap-3.5">
              <FolderKanban className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Серверная фильтрация и пагинация
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  SQL-поиск, сортировка, выбор размера страницы и единые схемы валидации Zod на клиенте и сервере.
                </p>
              </div>
            </div>

            <div className="p-5 flex items-start gap-3.5">
              <Users className="mt-0.5 h-5 w-5 text-blue-700 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Журнал аудита и управление ролями
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Полная история операций создания, изменения, удаления записей и смены ролей команды.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4 text-xs text-slate-500">
          <span>Vektor CRM & Projects</span>
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5" />
            Защищённый доступ по OAuth 2.0
          </span>
        </div>
      </footer>
    </div>
  );
}

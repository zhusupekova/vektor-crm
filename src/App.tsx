import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Briefcase,
  CheckSquare,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Shield,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AuthLanding } from './components/AuthLanding.tsx';
import { ClientsView } from './components/ClientsView.tsx';
import { OverviewView } from './components/OverviewView.tsx';
import { ProjectsView } from './components/ProjectsView.tsx';
import { TasksView } from './components/TasksView.tsx';
import { TeamRbacView } from './components/TeamRbacView.tsx';
import { sandbox, startDemo, authFetch, logOut, auth } from './lib/firebase.ts';
import { ROLE_LABELS, type DbUserProfile } from './types/app.ts';

type WorkspaceTab = 'overview' | 'clients' | 'projects' | 'tasks' | 'team';

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Обзор', icon: LayoutDashboard },
  { id: 'clients', label: 'Клиенты CRM', icon: Briefcase },
  { id: 'projects', label: 'Проекты', icon: FolderKanban },
  { id: 'tasks', label: 'Задачи', icon: CheckSquare },
  { id: 'team', label: 'Команда и RBAC', icon: Shield },
];

const TAB_TITLES: Record<WorkspaceTab, string> = {
  overview: 'Сводка рабочего пространства',
  clients: 'Клиенты CRM',
  projects: 'Проекты команды',
  tasks: 'Задачи и этапы',
  team: 'Команда, RBAC и схема БД',
};

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [dbUser, setDbUser] = useState<DbUserProfile | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [clientCreateSignal, setClientCreateSignal] = useState(0);
  const [projectCreateSignal, setProjectCreateSignal] = useState(0);
  const [taskCreateSignal, setTaskCreateSignal] = useState(0);

  const syncProfile = useCallback(async () => {
    setSyncError(null);
    try {
      const res = await authFetch('/api/me');
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Не удалось загрузить профиль');
      }
      setDbUser(json.user);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Ошибка подключения к серверу');
    }
  }, []);

  useEffect(() => {
    if (import.meta.env.MODE === 'pages') {
      import('./lib/demo').then(({ user }) => {
        setDbUser(user);
        setAuthReady(true);
      });
      return;
    }
    if (sandbox) {
      if (sessionStorage.getItem('vektor-session')) void syncProfile();
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        await syncProfile();
      } else {
        setDbUser(null);
      }
    });
    return () => unsub();
  }, [syncProfile]);

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        Проверка сессии...
      </div>
    );
  }

  if (sandbox && !sessionStorage.getItem('vektor-session')) {
    return <main className="min-h-screen grid place-items-center bg-slate-50 p-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-8 max-w-md shadow-sm">
        <h1 className="font-bold text-3xl">Vektor</h1>
        <p className="my-5 text-slate-600">Локальная демоверсия · PostgreSQL. Выберите роль для проверки прав доступа. Используйте только тестовые данные.</p>
        {['admin', 'member'].map(role => <button key={role} className="block w-full rounded-xl bg-blue-700 p-3 text-white my-2"
          onClick={() => startDemo(role).catch(() => setSyncError('Не удалось открыть демо'))}>
          {role === 'admin' ? 'Администратор' : 'Участник'}</button>)}
        <p role="alert">{syncError}</p>
      </section>
    </main>;
  }

  if (!sandbox && !firebaseUser && import.meta.env.MODE !== 'pages') {
    return <AuthLanding externalError={syncError} />;
  }

  if (!dbUser) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
        {syncError ? (
          <div className="max-w-md rounded-lg border border-red-200 bg-white p-6 text-center">
            <h1 className="text-base font-semibold text-slate-900">Ошибка синхронизации</h1>
            <p className="mt-2 text-sm text-slate-600">{syncError}</p>
            <div className="mt-4 flex justify-center gap-2">
              <button
                type="button"
                onClick={syncProfile}
                className="rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Повторить
              </button>
              <button
                type="button"
                onClick={() => logOut()}
                className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Выйти
              </button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-600">Инициализация рабочего пространства...</p>
        )}
      </div>
    );
  }

  const isAdmin = dbUser.role === 'admin';

  const handlePrimaryAction = () => {
    if (activeTab === 'clients' && isAdmin) {
      setClientCreateSignal((n) => n + 1);
      return;
    }
    if (activeTab === 'projects' && isAdmin) {
      setProjectCreateSignal((n) => n + 1);
      return;
    }
    if (activeTab === 'tasks') {
      setTaskCreateSignal((n) => n + 1);
      return;
    }
    setActiveTab('tasks');
    setTaskCreateSignal((n) => n + 1);
  };

  const primaryActionLabel =
    activeTab === 'clients' && isAdmin
      ? 'Новый клиент'
      : activeTab === 'projects' && isAdmin
        ? 'Новый проект'
        : 'Новая задача';

  const showPrimaryAction =
    activeTab === 'tasks' ||
    activeTab === 'overview' ||
    (activeTab === 'clients' && isAdmin) ||
    (activeTab === 'projects' && isAdmin);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white lg:shrink-0">
        <div className="flex h-14 items-center border-b border-slate-200 px-5">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Vektor
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Основная навигация">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <div className="text-sm font-medium text-slate-900 truncate">{dbUser.fullName}</div>
          <div className="mt-0.5 font-mono text-xs text-slate-500 truncate">{dbUser.email}</div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="font-medium text-blue-700">{ROLE_LABELS[dbUser.role]}</span>
            <button
              type="button"
              onClick={() => logOut()}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900"
            >
              <LogOut className="h-3.5 w-3.5" />
              Выйти
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden bg-slate-950/40"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <aside className="flex w-64 flex-col bg-white border-r border-slate-200">
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
              <span className="font-display text-lg font-bold tracking-tight text-slate-900">
                Vektor
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Закрыть меню"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 px-3 py-4">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-slate-200 p-4">
              <div className="text-sm font-medium text-slate-900 truncate">{dbUser.fullName}</div>
              <div className="mt-1 flex items-center justify-between text-xs">
                <span className="font-medium text-blue-700">{ROLE_LABELS[dbUser.role]}</span>
                <button
                  type="button"
                  onClick={() => logOut()}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Выйти
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Открыть навигацию"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 text-slate-600 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400">Vektor</span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-display text-sm font-semibold text-slate-900 truncate sm:text-base">
                {TAB_TITLES[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <a className="text-sm font-medium text-blue-700" href={import.meta.env.BASE_URL + 'api-docs/'} target={sandbox ? '_self' : '_blank'} rel="noreferrer">API</a>
            {showPrimaryAction && (
              <button
                type="button"
                onClick={handlePrimaryAction}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-blue-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{primaryActionLabel}</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8">
          <div className="mx-auto max-w-7xl">
            {import.meta.env.MODE === 'pages' && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-950">
                <span>Демо · Изменения задач сохраняются в этой вкладке.</span>
                <button className="font-semibold underline" onClick={() => {
                  sessionStorage.removeItem('vektor:tasks:v1');
                  location.reload();
                }}>Сбросить демо</button>
              </div>
            )}
            {activeTab === 'overview' && (
              <OverviewView onNavigate={(tab) => setActiveTab(tab)} />
            )}
            {activeTab === 'clients' && (
              <ClientsView
                currentUser={dbUser}
                openCreateSignal={clientCreateSignal}
              />
            )}
            {activeTab === 'projects' && (
              <ProjectsView
                currentUser={dbUser}
                openCreateSignal={projectCreateSignal}
              />
            )}
            {activeTab === 'tasks' && (
              <TasksView
                currentUser={dbUser}
                openCreateSignal={taskCreateSignal}
              />
            )}
            {activeTab === 'team' && (
              <TeamRbacView
                currentUser={dbUser}
                onCurrentUserUpdated={syncProfile}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

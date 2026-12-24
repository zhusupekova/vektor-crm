import { AlertCircle, Check, Database, Lock, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '../lib/firebase.ts';
import type { UserRole } from '../shared/validation.ts';
import {
  formatDateTimeRu,
  ROLE_LABELS,
  type AuditLogItem,
  type DbUserProfile,
  type PaginatedResponse,
  type TeamUserItem,
} from '../types/app.ts';
import { PaginationBar } from './PaginationBar.tsx';

interface TeamRbacViewProps {
  currentUser: DbUserProfile;
  onCurrentUserUpdated: () => void;
}

interface SchemaCounts {
  users: number;
  clients: number;
  projects: number;
  tasks: number;
  activityLogs: number;
}

const RBAC_MATRIX = [
  {
    resource: 'Клиенты CRM (clients)',
    admin: 'Чтение, создание, редактирование, удаление',
    member: 'Только чтение списка и деталей',
  },
  {
    resource: 'Проекты (projects)',
    admin: 'Чтение, создание, редактирование, удаление',
    member: 'Только чтение и просмотр прогресса',
  },
  {
    resource: 'Задачи (tasks)',
    admin: 'Полный доступ ко всем задачам',
    member: 'Создание задач; изменение назначенных/созданных; удаление только созданных собой',
  },
  {
    resource: 'Команда и роли (users)',
    admin: 'Просмотр команды, изменение ролей и отделов',
    member: 'Только просмотр справочника команды',
  },
  {
    resource: 'Журнал аудита (activity_logs)',
    admin: 'Полный доступ с фильтрацией и пагинацией',
    member: 'Доступ запрещён на сервере (HTTP 403)',
  },
];

const SCHEMA_TABLES = [
  {
    name: 'users',
    key: 'users' as const,
    relations: '1:N → clients, projects, tasks, activity_logs',
    indexes: 'users_uid_unique, users_email_unique, users_role_idx, users_email_idx',
  },
  {
    name: 'clients',
    key: 'clients' as const,
    relations: 'N:1 → users (SET NULL) · 1:N → projects',
    indexes: 'clients_status_idx, clients_owner_idx, clients_name_idx',
  },
  {
    name: 'projects',
    key: 'projects' as const,
    relations: 'N:1 → clients (CASCADE) · N:1 → users (SET NULL) · 1:N → tasks',
    indexes:
      'projects_code_unique, projects_client_idx, projects_lead_idx, projects_status_idx, projects_priority_idx, projects_due_date_idx',
  },
  {
    name: 'tasks',
    key: 'tasks' as const,
    relations: 'N:1 → projects (CASCADE) · N:1 → users (assignee / creator)',
    indexes: 'tasks_project_idx, tasks_assignee_idx, tasks_status_idx, tasks_due_date_idx',
  },
  {
    name: 'activity_logs',
    key: 'activityLogs' as const,
    relations: 'N:1 → users (SET NULL)',
    indexes: 'activity_logs_created_idx, activity_logs_entity_idx',
  },
];

export function TeamRbacView({ currentUser, onCurrentUserUpdated }: TeamRbacViewProps) {
  const isAdmin = currentUser.role === 'admin';

  const [team, setTeam] = useState<TeamUserItem[]>([]);
  const [teamLoading, setTeamLoading] = useState(true);
  const [teamError, setTeamError] = useState<string | null>(null);
  const [savingUserId, setSavingUserId] = useState<number | null>(null);
  const [roleFeedback, setRoleFeedback] = useState<string | null>(null);

  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logsTotalPages, setLogsTotalPages] = useState(1);
  const [logsPage, setLogsPage] = useState(1);
  const [logsPageSize, setLogsPageSize] = useState(10);
  const [entityFilter, setEntityFilter] = useState('all');
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsForbidden, setLogsForbidden] = useState(false);

  const [schemaCounts, setSchemaCounts] = useState<SchemaCounts | null>(null);

  const loadTeam = useCallback(async () => {
    setTeamLoading(true);
    setTeamError(null);
    try {
      const res = await authFetch('/api/users');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Не удалось загрузить команду');
      setTeam(json.items);
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : 'Ошибка загрузки команды');
    } finally {
      setTeamLoading(false);
    }
  }, []);

  const loadAuditLogs = useCallback(async () => {
    setLogsLoading(true);
    setLogsForbidden(false);
    try {
      const qs = new URLSearchParams({
        page: String(logsPage),
        pageSize: String(logsPageSize),
        entityType: entityFilter,
      });
      const res = await authFetch(`/api/audit-logs?${qs.toString()}`);
      if (res.status === 403) {
        setLogsForbidden(true);
        setLogs([]);
        return;
      }
      const json = (await res.json()) as PaginatedResponse<AuditLogItem> & { error?: string };
      if (!res.ok) throw new Error(json.error || 'Ошибка загрузки журнала');
      setLogs(json.items);
      setLogsTotal(json.total);
      setLogsTotalPages(json.totalPages);
    } catch {
      setLogs([]);
    } finally {
      setLogsLoading(false);
    }
  }, [logsPage, logsPageSize, entityFilter]);

  useEffect(() => {
    loadTeam();
    loadAuditLogs();
    authFetch('/api/schema-summary')
      .then((r) => r.json())
      .then((json) => {
        if (json.counts) setSchemaCounts(json.counts);
      })
      .catch(() => {});
  }, [loadTeam, loadAuditLogs]);

  const handleRoleChange = async (userId: number, nextRole: UserRole, department: string) => {
    setSavingUserId(userId);
    setTeamError(null);
    setRoleFeedback(null);
    try {
      const res = await authFetch(`/api/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole, department }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Не удалось обновить роль');
      }
      setRoleFeedback('Права доступа обновлены и записаны в журнал аудита.');
      await Promise.all([loadTeam(), loadAuditLogs()]);
      if (userId === currentUser.id) {
        onCurrentUserUpdated();
      }
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : 'Ошибка обновления роли');
    } finally {
      setSavingUserId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Участники команды и роли (RBAC)</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Ваша текущая роль:{' '}
              <span className="font-semibold text-slate-900">
                {ROLE_LABELS[currentUser.role]}
              </span>{' '}
              (<span className="font-mono">{currentUser.role}</span>)
            </p>
          </div>
          {roleFeedback && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <Check className="h-3.5 w-3.5" />
              {roleFeedback}
            </span>
          )}
        </div>

        {teamError && (
          <div className="border-b border-red-200 bg-red-50 px-5 py-3 text-xs text-red-800 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{teamError}</span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Сотрудник</th>
                <th className="px-5 py-3">Отдел</th>
                <th className="px-5 py-3">Роль RBAC</th>
                <th className="px-5 py-3 text-right">Проекты</th>
                <th className="px-5 py-3 text-right">Задачи</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {teamLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={5} className="px-5 py-3.5">
                      <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : (
                team.map((member) => (
                  <tr key={member.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <div className="font-medium text-slate-900">
                        {member.fullName}
                        {member.id === currentUser.id && (
                          <span className="ml-2 font-mono text-xs text-blue-700">(вы)</span>
                        )}
                      </div>
                      <div className="font-mono text-xs text-slate-500">{member.email}</div>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600">{member.department}</td>
                    <td className="px-5 py-3">
                      {isAdmin ? (
                        <select
                          value={member.role}
                          disabled={savingUserId === member.id}
                          onChange={(e) =>
                            handleRoleChange(
                              member.id,
                              e.target.value as UserRole,
                              member.department,
                            )
                          }
                          aria-label={`Роль для ${member.fullName}`}
                          className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                        >
                          <option value="admin">Администратор (admin)</option>
                          <option value="member">Участник (member)</option>
                        </select>
                      ) : (
                        <span className="text-xs font-medium text-slate-700">
                          {ROLE_LABELS[member.role]}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                      {member.ledProjectsCount}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                      {member.assignedTasksCount}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-6 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
            <ShieldCheck className="h-4 w-4 text-blue-700" />
            <h2 className="text-sm font-semibold text-slate-900">Матрица прав доступа (RBAC)</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 font-medium text-slate-500">
                  <th className="px-4 py-2.5">Ресурс</th>
                  <th className="px-4 py-2.5">Admin</th>
                  <th className="px-4 py-2.5">Member</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {RBAC_MATRIX.map((row) => (
                  <tr key={row.resource}>
                    <td className="px-4 py-3 font-medium text-slate-900">{row.resource}</td>
                    <td className="px-4 py-3 text-slate-700">{row.admin}</td>
                    <td className="px-4 py-3 text-slate-600">{row.member}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-6 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
            <Database className="h-4 w-4 text-blue-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              Реляционная схема PostgreSQL (Drizzle ORM)
            </h2>
          </div>
          <div className="divide-y divide-slate-200">
            {SCHEMA_TABLES.map((tbl) => (
              <div key={tbl.name} className="px-5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-900">
                    {tbl.name}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    {schemaCounts ? `${schemaCounts[tbl.key]} записей` : '—'}
                  </span>
                </div>
                <div className="mt-1 text-xs text-slate-600">{tbl.relations}</div>
                <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                  Индексы: {tbl.indexes}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Журнал аудита операций</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Автоматическая фиксация CRUD-операций и изменений ролей
            </p>
          </div>

          {!logsForbidden && (
            <select
              value={entityFilter}
              onChange={(e) => {
                setEntityFilter(e.target.value);
                setLogsPage(1);
              }}
              aria-label="Фильтр журнала по сущности"
              className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="all">Все сущности</option>
              <option value="client">Клиенты (client)</option>
              <option value="project">Проекты (project)</option>
              <option value="task">Задачи (task)</option>
              <option value="user">Пользователи (user)</option>
            </select>
          )}
        </div>

        {logsForbidden ? (
          <div className="flex items-center gap-3 px-5 py-8 text-xs text-slate-600">
            <Lock className="h-4 w-4 text-slate-400 shrink-0" />
            <span>
              Сервер вернул HTTP 403 Forbidden: полный журнал аудита доступен только пользователям с
              ролью <span className="font-mono font-semibold">admin</span>.
            </span>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 font-medium text-slate-500">
                    <th className="px-5 py-2.5">Время</th>
                    <th className="px-5 py-2.5">Инициатор</th>
                    <th className="px-5 py-2.5">Сущность</th>
                    <th className="px-5 py-2.5">Действие</th>
                    <th className="px-5 py-2.5">Описание</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {logsLoading ? (
                    Array.from({ length: 4 }).map((_, idx) => (
                      <tr key={idx}>
                        <td colSpan={5} className="px-5 py-3">
                          <div className="h-3.5 w-full animate-pulse rounded bg-slate-100" />
                        </td>
                      </tr>
                    ))
                  ) : logs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-8 text-center text-slate-500">
                        Записи аудита отсутствуют.
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-2.5 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {formatDateTimeRu(log.createdAt)}
                        </td>
                        <td className="px-5 py-2.5 text-slate-800">
                          {log.actorName || 'Система'}
                        </td>
                        <td className="px-5 py-2.5 font-mono text-slate-600">
                          {log.entityType}#{log.entityId}
                        </td>
                        <td className="px-5 py-2.5 font-mono text-slate-700">{log.action}</td>
                        <td className="px-5 py-2.5 text-slate-800">{log.summary}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <PaginationBar
              page={logsPage}
              pageSize={logsPageSize}
              total={logsTotal}
              totalPages={logsTotalPages}
              onPageChange={setLogsPage}
              onPageSizeChange={(next) => {
                setLogsPageSize(next);
                setLogsPage(1);
              }}
            />
          </>
        )}
      </section>
    </div>
  );
}

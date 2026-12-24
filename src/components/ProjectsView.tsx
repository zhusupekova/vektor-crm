import { AlertCircle, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '../lib/firebase.ts';
import {
  extractZodFieldErrors,
  PROJECT_PRIORITIES,
  PROJECT_STATUSES,
  projectPayloadSchema,
  type ProjectPriority,
  type ProjectStatus,
} from '../shared/validation.ts';
import {
  formatCurrencyRub,
  formatDateRu,
  PROJECT_PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  type ClientOption,
  type DbUserProfile,
  type PaginatedResponse,
  type ProjectItem,
  type TeamUserItem,
} from '../types/app.ts';
import { PaginationBar } from './PaginationBar.tsx';
import { SlideOverModal } from './SlideOverModal.tsx';

interface ProjectsViewProps {
  currentUser: DbUserProfile;
  openCreateSignal: number;
}

interface ProjectFormState {
  code: string;
  title: string;
  description: string;
  clientId: string;
  leadId: string;
  status: ProjectStatus;
  priority: ProjectPriority;
  budget: string;
  dueDate: string;
}

const EMPTY_FORM: ProjectFormState = {
  code: 'VK-110',
  title: '',
  description: '',
  clientId: '',
  leadId: '',
  status: 'planning',
  priority: 'medium',
  budget: '1200000',
  dueDate: '2027-03-01',
};

const STATUS_COLOR: Record<ProjectStatus, string> = {
  planning: 'text-slate-600',
  active: 'text-blue-700',
  on_hold: 'text-amber-700',
  completed: 'text-emerald-700',
};

const PRIORITY_COLOR: Record<ProjectPriority, string> = {
  low: 'text-slate-500',
  medium: 'text-slate-700',
  high: 'text-amber-700',
  critical: 'text-red-700',
};

export function ProjectsView({ currentUser, openCreateSignal }: ProjectsViewProps) {
  const isAdmin = currentUser.role === 'admin';

  const [rows, setRows] = useState<ProjectItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | ProjectPriority>('all');
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'createdAt' | 'budget' | 'dueDate'>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [clientOptions, setClientOptions] = useState<ClientOption[]>([]);
  const [teamOptions, setTeamOptions] = useState<TeamUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectItem | null>(null);
  const [form, setForm] = useState<ProjectFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    Promise.all([
      authFetch('/api/clients/options').then((r) => r.json()),
      authFetch('/api/users').then((r) => r.json()),
    ])
      .then(([cJson, uJson]) => {
        if (Array.isArray(cJson.items)) setClientOptions(cJson.items);
        if (Array.isArray(uJson.items)) setTeamOptions(uJson.items);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (openCreateSignal > 0 && isAdmin) {
      setEditingProject(null);
      setForm({
        ...EMPTY_FORM,
        clientId: clientOptions[0] ? String(clientOptions[0].id) : '',
        leadId: String(currentUser.id),
      });
      setFieldErrors({});
      setSubmitError(null);
      setModalOpen(true);
    }
  }, [openCreateSignal, isAdmin, clientOptions, currentUser.id]);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        search: debouncedSearch,
        status: statusFilter,
        priority: priorityFilter,
        clientId: clientFilter,
        sortBy,
        sortDir,
      });
      const res = await authFetch(`/api/projects?${qs.toString()}`);
      const json = (await res.json()) as PaginatedResponse<ProjectItem> & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Не удалось загрузить проекты');
      }
      setRows(json.items);
      setTotal(json.total);
      setTotalPages(json.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, debouncedSearch, statusFilter, priorityFilter, clientFilter, sortBy, sortDir]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const openCreateModal = () => {
    setEditingProject(null);
    setForm({
      ...EMPTY_FORM,
      clientId: clientOptions[0] ? String(clientOptions[0].id) : '',
      leadId: String(currentUser.id),
    });
    setFieldErrors({});
    setSubmitError(null);
    setModalOpen(true);
  };

  const openEditModal = (proj: ProjectItem) => {
    setEditingProject(proj);
    setForm({
      code: proj.code,
      title: proj.title,
      description: proj.description,
      clientId: String(proj.clientId),
      leadId: proj.leadId ? String(proj.leadId) : '',
      status: proj.status,
      priority: proj.priority,
      budget: String(proj.budget),
      dueDate: proj.dueDate,
    });
    setFieldErrors({});
    setSubmitError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setSubmitError(null);

    const candidate = {
      code: form.code,
      title: form.title,
      description: form.description,
      clientId: form.clientId ? Number(form.clientId) : 0,
      leadId: form.leadId ? Number(form.leadId) : null,
      status: form.status,
      priority: form.priority,
      budget: form.budget === '' ? -1 : Number(form.budget),
      dueDate: form.dueDate,
    };

    const parsed = projectPayloadSchema.safeParse(candidate);
    if (!parsed.success) {
      setFieldErrors(extractZodFieldErrors(parsed.error));
      return;
    }

    setSaving(true);
    try {
      const endpoint = editingProject ? `/api/projects/${editingProject.id}` : '/api/projects';
      const method = editingProject ? 'PATCH' : 'POST';
      const res = await authFetch(endpoint, {
        method,
        body: JSON.stringify(parsed.data),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.fieldErrors) setFieldErrors(json.fieldErrors);
        throw new Error(json.error || 'Не удалось сохранить проект');
      }
      setModalOpen(false);
      await loadProjects();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    setError(null);
    try {
      const res = await authFetch(`/api/projects/${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Не удалось удалить проект');
      }
      setConfirmDeleteId(null);
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка удаления');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {!isAdmin && (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
          Режим участника (<span className="font-mono">member</span>): вы видите все проекты и их
          связи с клиентами; создание, редактирование и удаление проектов закреплено за ролью администратора.
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setPage(1);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Все
            </button>
            {PROJECT_STATUSES.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setStatusFilter(status);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {PROJECT_STATUS_LABELS[status]}
              </button>
            ))}
          </div>

          <div className="relative min-w-60 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Код, название проекта или клиент..."
              className="h-9 w-full rounded-md border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3">
          <select
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value as 'all' | ProjectPriority);
              setPage(1);
            }}
            aria-label="Фильтр по приоритету"
            className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">Приоритет: любой</option>
            {PROJECT_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PROJECT_PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>

          <select
            value={clientFilter}
            onChange={(e) => {
              setClientFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Фильтр по клиенту"
            className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">Клиент: все</option>
            {clientOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={`${sortBy}:${sortDir}`}
            onChange={(e) => {
              const [field, dir] = e.target.value.split(':') as [
                'createdAt' | 'budget' | 'dueDate',
                'asc' | 'desc',
              ];
              setSortBy(field);
              setSortDir(dir);
              setPage(1);
            }}
            aria-label="Сортировка проектов"
            className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="createdAt:desc">Сначала новые</option>
            <option value="dueDate:asc">Дедлайн: ближайшие</option>
            <option value="budget:desc">Бюджет: по убыванию</option>
            <option value="budget:asc">Бюджет: по возрастанию</option>
          </select>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Код и проект</th>
                <th className="px-4 py-3">Клиент CRM</th>
                <th className="px-4 py-3">Статус</th>
                <th className="px-4 py-3">Приоритет</th>
                <th className="px-4 py-3">Задачи</th>
                <th className="px-4 py-3">Дедлайн</th>
                <th className="px-4 py-3 text-right">Бюджет</th>
                {isAdmin && <th className="px-4 py-3 text-right">Действия</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={isAdmin ? 8 : 7} className="px-4 py-3.5">
                      <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="px-4 py-12 text-center">
                    <p className="text-sm font-medium text-slate-900">Проекты не найдены</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Сбросьте фильтры или создайте новый проект для клиента.
                    </p>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={openCreateModal}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Создать проект
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                rows.map((proj) => (
                  <tr key={proj.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-500">
                          {proj.code}
                        </span>
                        <span className="font-medium text-slate-900">{proj.title}</span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        Руководитель: {proj.leadName || 'Не назначен'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">
                      {proj.clientName || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${STATUS_COLOR[proj.status]}`}
                      >
                        {PROJECT_STATUS_LABELS[proj.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-medium whitespace-nowrap ${PRIORITY_COLOR[proj.priority]}`}
                      >
                        {PROJECT_PRIORITY_LABELS[proj.priority]}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-700">
                      {proj.tasksDone}/{proj.tasksTotal}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateRu(proj.dueDate)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-medium tabular-nums text-slate-900 whitespace-nowrap">
                      {formatCurrencyRub(proj.budget)}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        {confirmDeleteId === proj.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingId === proj.id}
                              onClick={() => handleDelete(proj.id)}
                              className="rounded border border-red-300 bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-700"
                            >
                              {deletingId === proj.id ? 'Удаление...' : 'Удалить'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
                            >
                              Отмена
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(proj)}
                              title="Редактировать"
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(proj.id)}
                              title="Удалить"
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          page={page}
          pageSize={pageSize}
          total={total}
          totalPages={totalPages}
          onPageChange={setPage}
          onPageSizeChange={(next) => {
            setPageSize(next);
            setPage(1);
          }}
        />
      </div>

      <SlideOverModal
        open={modalOpen}
        title={editingProject ? `Редактирование ${editingProject.code}` : 'Новый проект'}
        subtitle="Проект связывается внешним ключом с клиентом CRM (onDelete: cascade)"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {submitError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {submitError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Код проекта</label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                className="mt-1 h-9 w-full rounded-md border border-slate-300 px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
                placeholder="VK-110"
              />
              {fieldErrors.code && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.code}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">Клиент CRM</label>
              <select
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="">Выберите клиента...</option>
                {clientOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {fieldErrors.clientId && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.clientId}</p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Название проекта</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="mt-1 h-9 w-full rounded-md border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              placeholder="Внедрение биллинга и отчётности"
            />
            {fieldErrors.title && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.title}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Описание</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              placeholder="Ключевые этапы, цели и требования..."
            />
            {fieldErrors.description && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.description}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Статус</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ProjectStatus })}
                className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none"
              >
                {PROJECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {PROJECT_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Приоритет</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as ProjectPriority })}
                className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none"
              >
                {PROJECT_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PROJECT_PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Бюджет (₽)</label>
              <input
                type="number"
                min={0}
                value={form.budget}
                onChange={(e) => setForm({ ...form, budget: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-slate-300 px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
              {fieldErrors.budget && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.budget}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Дедлайн</label>
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-slate-300 px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
              {fieldErrors.dueDate && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.dueDate}</p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Руководитель проекта</label>
            <select
              value={form.leadId}
              onChange={(e) => setForm({ ...form, leadId: e.target.value })}
              className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none"
            >
              <option value="">Не назначен</option>
              {teamOptions.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.department})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {saving ? 'Сохранение...' : editingProject ? 'Сохранить изменения' : 'Создать проект'}
            </button>
          </div>
        </form>
      </SlideOverModal>
    </div>
  );
}

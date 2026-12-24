import { AlertCircle, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '../lib/firebase.ts';
import {
  extractZodFieldErrors,
  TASK_PRIORITIES,
  TASK_STATUSES,
  taskPayloadSchema,
  type TaskPriority,
  type TaskStatus,
} from '../shared/validation.ts';
import {
  formatDateRu,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  type DbUserProfile,
  type PaginatedResponse,
  type ProjectOption,
  type TaskItem,
  type TeamUserItem,
} from '../types/app.ts';
import { PaginationBar } from './PaginationBar.tsx';
import { SlideOverModal } from './SlideOverModal.tsx';

interface TasksViewProps {
  currentUser: DbUserProfile;
  openCreateSignal: number;
}

interface TaskFormState {
  projectId: string;
  assigneeId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  estimateHours: string;
  dueDate: string;
}

const EMPTY_FORM: TaskFormState = {
  projectId: '',
  assigneeId: '',
  title: '',
  description: '',
  status: 'backlog',
  priority: 'medium',
  estimateHours: '8',
  dueDate: '2027-01-15',
};

const TASK_STATUS_COLOR: Record<TaskStatus, string> = {
  backlog: 'text-slate-600',
  in_progress: 'text-blue-700',
  review: 'text-amber-700',
  done: 'text-emerald-700',
};

const TASK_PRIORITY_COLOR: Record<TaskPriority, string> = {
  low: 'text-slate-500',
  medium: 'text-slate-700',
  high: 'text-red-700',
};

export function TasksView({ currentUser, openCreateSignal }: TasksViewProps) {
  const isAdmin = currentUser.role === 'admin';

  const [rows, setRows] = useState<TaskItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [onlyMine, setOnlyMine] = useState(false);

  const [projectOptions, setProjectOptions] = useState<ProjectOption[]>([]);
  const [teamOptions, setTeamOptions] = useState<TeamUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [form, setForm] = useState<TaskFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    Promise.all([
      authFetch('/api/projects/options').then((r) => r.json()),
      authFetch('/api/users').then((r) => r.json()),
    ])
      .then(([pJson, uJson]) => {
        if (Array.isArray(pJson.items)) setProjectOptions(pJson.items);
        if (Array.isArray(uJson.items)) setTeamOptions(uJson.items);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (openCreateSignal > 0) {
      setEditingTask(null);
      setForm({
        ...EMPTY_FORM,
        projectId: projectOptions[0] ? String(projectOptions[0].id) : '',
        assigneeId: String(currentUser.id),
      });
      setFieldErrors({});
      setSubmitError(null);
      setModalOpen(true);
    }
  }, [openCreateSignal, projectOptions, currentUser.id]);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        search: debouncedSearch,
        status: statusFilter,
        priority: priorityFilter,
        projectId: projectFilter,
        assigneeId: onlyMine ? 'me' : 'all',
        sortBy: 'dueDate',
        sortDir: 'asc',
      });
      const res = await authFetch(`/api/tasks?${qs.toString()}`);
      const json = (await res.json()) as PaginatedResponse<TaskItem> & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Не удалось загрузить задачи');
      }
      setRows(json.items);
      setTotal(json.total);
      setTotalPages(json.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, debouncedSearch, statusFilter, priorityFilter, projectFilter, onlyMine]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const canModifyTask = (task: TaskItem) =>
    isAdmin || task.assigneeId === currentUser.id || task.createdById === currentUser.id;

  const canDeleteTask = (task: TaskItem) =>
    isAdmin || task.createdById === currentUser.id;

  const openCreateModal = () => {
    setEditingTask(null);
    setForm({
      ...EMPTY_FORM,
      projectId: projectOptions[0] ? String(projectOptions[0].id) : '',
      assigneeId: String(currentUser.id),
    });
    setFieldErrors({});
    setSubmitError(null);
    setModalOpen(true);
  };

  const openEditModal = (task: TaskItem) => {
    setEditingTask(task);
    setForm({
      projectId: String(task.projectId),
      assigneeId: task.assigneeId ? String(task.assigneeId) : '',
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      estimateHours: String(task.estimateHours),
      dueDate: task.dueDate,
    });
    setFieldErrors({});
    setSubmitError(null);
    setModalOpen(true);
  };

  const handleQuickStatusChange = async (task: TaskItem, nextStatus: TaskStatus) => {
    setUpdatingStatusId(task.id);
    setError(null);
    try {
      const res = await authFetch(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          projectId: task.projectId,
          assigneeId: task.assigneeId,
          title: task.title,
          description: task.description,
          status: nextStatus,
          priority: task.priority,
          estimateHours: task.estimateHours,
          dueDate: task.dueDate,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Не удалось обновить статус задачи');
      }
      await loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка обновления');
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setSubmitError(null);

    const candidate = {
      projectId: form.projectId ? Number(form.projectId) : 0,
      assigneeId: form.assigneeId ? Number(form.assigneeId) : null,
      title: form.title,
      description: form.description,
      status: form.status,
      priority: form.priority,
      estimateHours: form.estimateHours === '' ? 0 : Number(form.estimateHours),
      dueDate: form.dueDate,
    };

    const parsed = taskPayloadSchema.safeParse(candidate);
    if (!parsed.success) {
      setFieldErrors(extractZodFieldErrors(parsed.error));
      return;
    }

    setSaving(true);
    try {
      const endpoint = editingTask ? `/api/tasks/${editingTask.id}` : '/api/tasks';
      const method = editingTask ? 'PATCH' : 'POST';
      const res = await authFetch(endpoint, {
        method,
        body: JSON.stringify(parsed.data),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.fieldErrors) setFieldErrors(json.fieldErrors);
        throw new Error(json.error || 'Не удалось сохранить задачу');
      }
      setModalOpen(false);
      await loadTasks();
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
      const res = await authFetch(`/api/tasks/${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Не удалось удалить задачу');
      }
      setConfirmDeleteId(null);
      await loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка удаления');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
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
            {TASK_STATUSES.map((status) => (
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
                {TASK_STATUS_LABELS[status]}
              </button>
            ))}
          </div>

          <div className="relative min-w-60 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Поиск задачи или кода проекта..."
              className="h-9 w-full rounded-md border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3">
          <select
            value={projectFilter}
            onChange={(e) => {
              setProjectFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Фильтр по проекту"
            className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">Проект: все</option>
            {projectOptions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.title}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value as 'all' | TaskPriority);
              setPage(1);
            }}
            aria-label="Фильтр по приоритету"
            className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">Приоритет: любой</option>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {TASK_PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>

          <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-700 hover:bg-slate-50">
            <input
              type="checkbox"
              checked={onlyMine}
              onChange={(e) => {
                setOnlyMine(e.target.checked);
                setPage(1);
              }}
              className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
            />
            <span>Только назначенные мне</span>
          </label>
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
                <th className="px-4 py-3">Задача</th>
                <th className="px-4 py-3">Проект</th>
                <th className="px-4 py-3">Исполнитель</th>
                <th className="px-4 py-3">Статус</th>
                <th className="px-4 py-3">Приоритет</th>
                <th className="px-4 py-3 text-right">Оценка</th>
                <th className="px-4 py-3">Срок</th>
                <th className="px-4 py-3 text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={8} className="px-4 py-3.5">
                      <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center">
                    <p className="text-sm font-medium text-slate-900">Задачи не найдены</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Измените фильтры или создайте новую задачу в проекте.
                    </p>
                    <button
                      type="button"
                      onClick={openCreateModal}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Создать задачу
                    </button>
                  </td>
                </tr>
              ) : (
                rows.map((task) => {
                  const editable = canModifyTask(task);
                  const deletable = canDeleteTask(task);

                  return (
                    <tr key={task.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 max-w-md">
                        <div className="font-medium text-slate-900">{task.title}</div>
                        {task.description && (
                          <div className="mt-0.5 truncate text-xs text-slate-500 max-w-sm">
                            {task.description}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-slate-700">
                          {task.projectCode || '—'}
                        </div>
                        <div className="text-xs text-slate-500 truncate max-w-[160px]">
                          {task.projectTitle}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {task.assigneeName || 'Не назначен'}
                      </td>
                      <td className="px-4 py-3">
                        {editable ? (
                          <select
                            value={task.status}
                            disabled={updatingStatusId === task.id}
                            onChange={(e) =>
                              handleQuickStatusChange(task, e.target.value as TaskStatus)
                            }
                            aria-label={`Статус задачи ${task.title}`}
                            className={`h-7 rounded border border-slate-200 bg-white px-2 text-xs font-semibold focus:border-blue-600 focus:outline-none ${TASK_STATUS_COLOR[task.status]}`}
                          >
                            {TASK_STATUSES.map((s) => (
                              <option key={s} value={s} className="text-slate-900">
                                {TASK_STATUS_LABELS[s]}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={`text-xs font-semibold whitespace-nowrap ${TASK_STATUS_COLOR[task.status]}`}
                          >
                            {TASK_STATUS_LABELS[task.status]}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-xs font-medium whitespace-nowrap ${TASK_PRIORITY_COLOR[task.priority]}`}
                        >
                          {TASK_PRIORITY_LABELS[task.priority]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        {task.estimateHours} ч
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                        {formatDateRu(task.dueDate)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {confirmDeleteId === task.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingId === task.id}
                              onClick={() => handleDelete(task.id)}
                              className="rounded border border-red-300 bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-700"
                            >
                              {deletingId === task.id ? 'Удаление...' : 'Удалить'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
                            >
                              Отмена
                            </button>
                          </div>
                        ) : editable || deletable ? (
                          <div className="inline-flex items-center gap-1">
                            {editable && (
                              <button
                                type="button"
                                onClick={() => openEditModal(task)}
                                title="Редактировать"
                                className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {deletable && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(task.id)}
                                title="Удалить"
                                className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Только чтение</span>
                        )}
                      </td>
                    </tr>
                  );
                })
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
        title={editingTask ? 'Редактирование задачи' : 'Новая задача'}
        subtitle="Участник может изменять свои и назначенные ему задачи; администратор — любые"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {submitError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {submitError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">Проект</label>
            <select
              value={form.projectId}
              onChange={(e) => setForm({ ...form, projectId: e.target.value })}
              className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none"
            >
              <option value="">Выберите проект...</option>
              {projectOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.title}
                </option>
              ))}
            </select>
            {fieldErrors.projectId && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.projectId}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Название задачи</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="mt-1 h-9 w-full rounded-md border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              placeholder="Добавить серверную пагинацию в таблицу заказов"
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
              placeholder="Критерии приёмки и технические заметки..."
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
                onChange={(e) => setForm({ ...form, status: e.target.value as TaskStatus })}
                className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none"
              >
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {TASK_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Приоритет</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as TaskPriority })}
                className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none"
              >
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {TASK_PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Оценка (часы)</label>
              <input
                type="number"
                min={1}
                max={500}
                value={form.estimateHours}
                onChange={(e) => setForm({ ...form, estimateHours: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-slate-300 px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
              {fieldErrors.estimateHours && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.estimateHours}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Срок выполнения</label>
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
            <label className="block text-xs font-medium text-slate-700">Исполнитель</label>
            <select
              value={form.assigneeId}
              onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}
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
              {saving ? 'Сохранение...' : editingTask ? 'Сохранить задачу' : 'Создать задачу'}
            </button>
          </div>
        </form>
      </SlideOverModal>
    </div>
  );
}

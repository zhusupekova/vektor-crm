import { AlertCircle, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '../lib/firebase.ts';
import {
  CLIENT_STATUSES,
  clientPayloadSchema,
  extractZodFieldErrors,
  type ClientStatus,
} from '../shared/validation.ts';
import {
  CLIENT_STATUS_LABELS,
  formatCurrencyRub,
  type ClientItem,
  type DbUserProfile,
  type PaginatedResponse,
  type TeamUserItem,
} from '../types/app.ts';
import { PaginationBar } from './PaginationBar.tsx';
import { SlideOverModal } from './SlideOverModal.tsx';

interface ClientsViewProps {
  currentUser: DbUserProfile;
  openCreateSignal: number;
}

interface ClientFormState {
  name: string;
  industry: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  status: ClientStatus;
  annualValue: string;
  ownerId: string;
}

const EMPTY_FORM: ClientFormState = {
  name: '',
  industry: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  status: 'lead',
  annualValue: '1500000',
  ownerId: '',
};

const STATUS_TEXT_CLASS: Record<ClientStatus, string> = {
  active: 'text-emerald-700',
  lead: 'text-blue-700',
  paused: 'text-amber-700',
  archived: 'text-slate-500',
};

export function ClientsView({ currentUser, openCreateSignal }: ClientsViewProps) {
  const isAdmin = currentUser.role === 'admin';

  const [rows, setRows] = useState<ClientItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ClientStatus>('all');
  const [sortBy, setSortBy] = useState<'createdAt' | 'name' | 'annualValue'>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [teamOptions, setTeamOptions] = useState<TeamUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientItem | null>(null);
  const [form, setForm] = useState<ClientFormState>(EMPTY_FORM);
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
    if (openCreateSignal > 0 && isAdmin) {
      setEditingClient(null);
      setForm({ ...EMPTY_FORM, ownerId: String(currentUser.id) });
      setFieldErrors({});
      setSubmitError(null);
      setModalOpen(true);
    }
  }, [openCreateSignal, isAdmin, currentUser.id]);

  const loadClients = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        search: debouncedSearch,
        status: statusFilter,
        sortBy,
        sortDir,
      });
      const res = await authFetch(`/api/clients?${qs.toString()}`);
      const json = (await res.json()) as PaginatedResponse<ClientItem> & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Не удалось загрузить клиентов');
      }
      setRows(json.items);
      setTotal(json.total);
      setTotalPages(json.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, debouncedSearch, statusFilter, sortBy, sortDir]);

  useEffect(() => {
    loadClients();
  }, [loadClients]);

  useEffect(() => {
    authFetch('/api/users')
      .then((res) => res.json())
      .then((json) => {
        if (Array.isArray(json.items)) setTeamOptions(json.items);
      })
      .catch(() => {});
  }, []);

  const openCreateModal = () => {
    setEditingClient(null);
    setForm({ ...EMPTY_FORM, ownerId: String(currentUser.id) });
    setFieldErrors({});
    setSubmitError(null);
    setModalOpen(true);
  };

  const openEditModal = (client: ClientItem) => {
    setEditingClient(client);
    setForm({
      name: client.name,
      industry: client.industry,
      contactName: client.contactName,
      contactEmail: client.contactEmail,
      contactPhone: client.contactPhone,
      status: client.status,
      annualValue: String(client.annualValue),
      ownerId: client.ownerId ? String(client.ownerId) : '',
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
      name: form.name,
      industry: form.industry,
      contactName: form.contactName,
      contactEmail: form.contactEmail,
      contactPhone: form.contactPhone,
      status: form.status,
      annualValue: form.annualValue === '' ? -1 : Number(form.annualValue),
      ownerId: form.ownerId ? Number(form.ownerId) : null,
    };

    const parsed = clientPayloadSchema.safeParse(candidate);
    if (!parsed.success) {
      setFieldErrors(extractZodFieldErrors(parsed.error));
      return;
    }

    setSaving(true);
    try {
      const endpoint = editingClient ? `/api/clients/${editingClient.id}` : '/api/clients';
      const method = editingClient ? 'PATCH' : 'POST';
      const res = await authFetch(endpoint, {
        method,
        body: JSON.stringify(parsed.data),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.fieldErrors) setFieldErrors(json.fieldErrors);
        throw new Error(json.error || 'Не удалось сохранить клиента');
      }
      setModalOpen(false);
      await loadClients();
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
      const res = await authFetch(`/api/clients/${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Не удалось удалить клиента');
      }
      setConfirmDeleteId(null);
      await loadClients();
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
          Режим участника (<span className="font-mono">member</span>): просмотр базы клиентов CRM
          открыт, создание, редактирование и удаление клиентов доступны только администраторам.
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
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
          {CLIENT_STATUSES.map((status) => (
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
              {CLIENT_STATUS_LABELS[status]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-60 flex-1 sm:flex-initial">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Поиск по компании, отрасли, email..."
              className="h-9 w-full rounded-md border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <select
            value={`${sortBy}:${sortDir}`}
            onChange={(e) => {
              const [field, dir] = e.target.value.split(':') as [
                'createdAt' | 'name' | 'annualValue',
                'asc' | 'desc',
              ];
              setSortBy(field);
              setSortDir(dir);
              setPage(1);
            }}
            aria-label="Сортировка клиентов"
            className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="createdAt:desc">Сначала новые</option>
            <option value="annualValue:desc">Контракт: по убыванию</option>
            <option value="annualValue:asc">Контракт: по возрастанию</option>
            <option value="name:asc">Название: А–Я</option>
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
                <th className="px-4 py-3">Компания и отрасль</th>
                <th className="px-4 py-3">Контактное лицо</th>
                <th className="px-4 py-3">Статус</th>
                <th className="px-4 py-3">Аккаунт-менеджер</th>
                <th className="px-4 py-3 text-right">Проекты</th>
                <th className="px-4 py-3 text-right">Годовой контракт</th>
                {isAdmin && <th className="px-4 py-3 text-right">Действия</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={isAdmin ? 7 : 6} className="px-4 py-3.5">
                      <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="px-4 py-12 text-center">
                    <p className="text-sm font-medium text-slate-900">Клиенты не найдены</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Попробуйте изменить параметры поиска или фильтра статуса.
                    </p>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={openCreateModal}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Добавить первого клиента
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                rows.map((client) => (
                  <tr key={client.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{client.name}</div>
                      <div className="text-xs text-slate-500">{client.industry}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-medium text-slate-800">
                        {client.contactName}
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        {client.contactEmail}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${STATUS_TEXT_CLASS[client.status]}`}
                      >
                        {CLIENT_STATUS_LABELS[client.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {client.ownerName || 'Не назначен'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                      {client.projectsCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-medium tabular-nums text-slate-900">
                      {formatCurrencyRub(client.annualValue)}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        {confirmDeleteId === client.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingId === client.id}
                              onClick={() => handleDelete(client.id)}
                              className="rounded border border-red-300 bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-700"
                            >
                              {deletingId === client.id ? 'Удаление...' : 'Удалить'}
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
                              onClick={() => openEditModal(client)}
                              title="Редактировать"
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(client.id)}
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
        title={editingClient ? 'Редактирование клиента' : 'Новый клиент CRM'}
        subtitle="Валидация выполняется через общую схему Zod на клиенте и сервере"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {submitError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {submitError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">Название компании</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 h-9 w-full rounded-md border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              placeholder="ООО «СеверЛогистик»"
            />
            {fieldErrors.name && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.name}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Отрасль</label>
              <input
                type="text"
                value={form.industry}
                onChange={(e) => setForm({ ...form, industry: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                placeholder="Логистика"
              />
              {fieldErrors.industry && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.industry}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Статус в CRM</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ClientStatus })}
                className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none"
              >
                {CLIENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {CLIENT_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
              {fieldErrors.status && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.status}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Контактное лицо</label>
              <input
                type="text"
                value={form.contactName}
                onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                placeholder="Ольга Смирнова"
              />
              {fieldErrors.contactName && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.contactName}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Email контакта</label>
              <input
                type="email"
                value={form.contactEmail}
                onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                placeholder="contact@example.com"
              />
              {fieldErrors.contactEmail && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.contactEmail}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Телефон</label>
              <input
                type="text"
                value={form.contactPhone}
                onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                placeholder="+7 (495) 000-00-00"
              />
              {fieldErrors.contactPhone && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.contactPhone}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Годовой контракт (₽)
              </label>
              <input
                type="number"
                min={0}
                value={form.annualValue}
                onChange={(e) => setForm({ ...form, annualValue: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-slate-300 px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
              {fieldErrors.annualValue && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.annualValue}</p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Ответственный</label>
            <select
              value={form.ownerId}
              onChange={(e) => setForm({ ...form, ownerId: e.target.value })}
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
              {saving ? 'Сохранение...' : editingClient ? 'Сохранить изменения' : 'Создать клиента'}
            </button>
          </div>
        </form>
      </SlideOverModal>
    </div>
  );
}

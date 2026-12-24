import { AlertCircle, ArrowUpRight, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '../lib/firebase.ts';
import {
  CLIENT_STATUS_LABELS,
  formatCurrencyRub,
  formatDateTimeRu,
  PROJECT_STATUS_LABELS,
  TASK_STATUS_LABELS,
  type OverviewData,
} from '../types/app.ts';

interface OverviewViewProps {
  onNavigate: (tab: 'clients' | 'projects' | 'tasks' | 'team') => void;
}

export function OverviewView({ onNavigate }: OverviewViewProps) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/overview');
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Не удалось загрузить обзор');
      }
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки данных');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((item) => (
            <div key={item} className="h-28 animate-pulse rounded-lg border border-slate-200 bg-white p-5" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-lg border border-slate-200 bg-white p-5" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-lg border border-red-200 bg-white p-6">
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 text-red-600 shrink-0" />
          <div className="flex-1">
            <h2 className="text-sm font-semibold text-slate-900">Ошибка загрузки сводки</h2>
            <p className="mt-1 text-sm text-slate-600">{error}</p>
            <button
              type="button"
              onClick={loadOverview}
              className="mt-3 inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Повторить
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { kpis } = data;
  const taskCompletionPct =
    kpis.totalTasks > 0 ? Math.round((kpis.doneTasks / kpis.totalTasks) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 overflow-hidden rounded-lg border border-slate-200 bg-white sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Активные клиенты CRM</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {kpis.activeClients}{' '}
            <span className="text-sm font-normal text-slate-400">/ {kpis.totalClients}</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('clients')}
            className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
          >
            Открыть базу клиентов
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Годовая выручка активных</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {formatCurrencyRub(kpis.activeRevenue)}
          </div>
          <div className="mt-3 text-xs text-slate-500">Подтверждённые контракты</div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Активные проекты</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {kpis.activeProjects}{' '}
            <span className="text-sm font-normal text-slate-400">/ {kpis.totalProjects}</span>
          </div>
          <div className="mt-3 font-mono text-xs tabular-nums text-slate-500">
            Бюджет: {formatCurrencyRub(kpis.activeBudget)}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Выполнение задач</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {kpis.doneTasks}{' '}
            <span className="text-sm font-normal text-slate-400">/ {kpis.totalTasks}</span>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-100">
              <div
                className="h-full bg-emerald-600 transition-all"
                style={{ width: `${taskCompletionPct}%` }}
              />
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-600">
              {taskCompletionPct}%
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Воронка и распределение статусов</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Агрегация PostgreSQL по текущим записям
            </p>
          </div>

          <div className="divide-y divide-slate-200">
            <div className="p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                <span>Клиенты по этапам</span>
                <button
                  type="button"
                  onClick={() => onNavigate('clients')}
                  className="text-blue-700 hover:underline"
                >
                  Все клиенты
                </button>
              </div>
              <div className="mt-3 space-y-2.5">
                {(['active', 'lead', 'paused', 'archived'] as const).map((status) => {
                  const found = data.clientBreakdown.find((b) => b.status === status)?.count ?? 0;
                  const pct = kpis.totalClients > 0 ? Math.round((found / kpis.totalClients) * 100) : 0;
                  return (
                    <div key={status} className="grid grid-cols-12 items-center gap-2 text-xs">
                      <span className="col-span-4 text-slate-600">
                        {CLIENT_STATUS_LABELS[status]}
                      </span>
                      <div className="col-span-6 h-1.5 overflow-hidden rounded-sm bg-slate-100">
                        <div className="h-full bg-slate-700" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="col-span-2 text-right font-mono tabular-nums text-slate-900">
                        {found}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                <span>Проекты по статусам</span>
                <button
                  type="button"
                  onClick={() => onNavigate('projects')}
                  className="text-blue-700 hover:underline"
                >
                  Все проекты
                </button>
              </div>
              <div className="mt-3 space-y-2.5">
                {(['active', 'planning', 'on_hold', 'completed'] as const).map((status) => {
                  const found = data.projectBreakdown.find((b) => b.status === status)?.count ?? 0;
                  const pct =
                    kpis.totalProjects > 0 ? Math.round((found / kpis.totalProjects) * 100) : 0;
                  return (
                    <div key={status} className="grid grid-cols-12 items-center gap-2 text-xs">
                      <span className="col-span-4 text-slate-600">
                        {PROJECT_STATUS_LABELS[status]}
                      </span>
                      <div className="col-span-6 h-1.5 overflow-hidden rounded-sm bg-slate-100">
                        <div className="h-full bg-blue-700" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="col-span-2 text-right font-mono tabular-nums text-slate-900">
                        {found}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                <span>Задачи по стадиям</span>
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="text-blue-700 hover:underline"
                >
                  К задачам
                </button>
              </div>
              <div className="mt-3 space-y-2.5">
                {(['backlog', 'in_progress', 'review', 'done'] as const).map((status) => {
                  const found = data.taskBreakdown.find((b) => b.status === status)?.count ?? 0;
                  const pct = kpis.totalTasks > 0 ? Math.round((found / kpis.totalTasks) * 100) : 0;
                  return (
                    <div key={status} className="grid grid-cols-12 items-center gap-2 text-xs">
                      <span className="col-span-4 text-slate-600">
                        {TASK_STATUS_LABELS[status]}
                      </span>
                      <div className="col-span-6 h-1.5 overflow-hidden rounded-sm bg-slate-100">
                        <div className="h-full bg-emerald-600" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="col-span-2 text-right font-mono tabular-nums text-slate-900">
                        {found}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Последние события команды</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Операции, зафиксированные в таблице <span className="font-mono">activity_logs</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('team')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Журнал и RBAC
            </button>
          </div>

          {data.recentActivity.length === 0 ? (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-500">
              События появятся после первых изменений в системе.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {data.recentActivity.map((log) => (
                <div key={log.id} className="flex items-start justify-between gap-4 px-5 py-3.5">
                  <div>
                    <p className="text-sm text-slate-900">{log.summary}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      <span>{log.actorName || 'Система'}</span>
                      <span className="mx-1.5 text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono">{log.entityType}</span>
                      <span className="mx-1.5 text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono">{log.action}</span>
                    </p>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap shrink-0">
                    {formatDateTimeRu(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

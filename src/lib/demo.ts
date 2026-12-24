import type { DbUserProfile } from '../types/app';

const dates = { createdAt: '2026-01-12', updatedAt: '2026-01-15' };
export const user: DbUserProfile = {
  id: 1, uid: 'demo', email: 'demo@example.org', fullName: 'Алия К.',
  role: 'member', department: 'Дизайн', ...dates,
};

const client = {
  id: 1, name: 'Студия Север', industry: 'Интерьеры', contactName: 'Анна',
  contactEmail: 'studio@example.org', contactPhone: '—', status: 'active',
  annualValue: 120000, projectsCount: 1, ownerId: 1, ownerName: user.fullName, ...dates,
};
const project = {
  id: 1, code: 'WEB-01', title: 'Сайт студии', description: 'Каталог интерьеров',
  clientId: 1, clientName: client.name, leadId: 1, leadName: user.fullName,
  status: 'active', priority: 'high', budget: 60000, dueDate: '2027-01-31',
  tasksTotal: 2, tasksDone: 1, ...dates,
};
const tasks = ['Собрать прототип', 'Согласовать галерею'].map((title, i) => ({
  id: i + 1, title, projectId: 1, projectCode: project.code, projectTitle: project.title,
  assigneeId: 1, assigneeName: user.fullName, createdById: 1, description: '',
  status: i ? 'in_progress' : 'done', priority: 'medium', estimateHours: 8,
  dueDate: project.dueDate, ...dates,
}));

export function preview(input: string, init: RequestInit) {
  if (init.method && init.method !== 'GET') {
    return Response.json({ error: 'Демо доступно только для просмотра' }, { status: 403 });
  }
  const url = new URL(input, location.origin);
  const resource = url.pathname.split('/')[2];
  const active = [{ status: 'active', count: 1 }];
  if (resource === 'overview') return Response.json({
    kpis: { totalClients: 1, activeClients: 1, activeRevenue: client.annualValue,
      totalProjects: 1, activeProjects: 1, activeBudget: project.budget, totalTasks: 2, doneTasks: 1 },
    clientBreakdown: active, projectBreakdown: active, recentActivity: [],
    taskBreakdown: tasks.map(({ status }) => ({ status, count: 1 })),
  });
  const records = { clients: [client], projects: [project], tasks, users: [user] };
  const rows = records[resource as keyof typeof records] ?? [];
  const search = (url.searchParams.get('search') || url.searchParams.get('q') || '').toLowerCase();
  const items = rows.filter(row => JSON.stringify(row).toLowerCase().includes(search)
    && ['status', 'priority'].every(key => {
      const value = url.searchParams.get(key);
      return !value || value === 'all' || Reflect.get(row, key) === value;
    }));
  return Response.json({ items, total: items.length, page: 1, totalPages: 1, pageSize: 10 });
}

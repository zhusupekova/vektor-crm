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
const initialTasks = ['Собрать прототип', 'Согласовать галерею'].map((title, i) => ({
  id: i + 1, title, projectId: 1, projectCode: project.code, projectTitle: project.title,
  assigneeId: 1, assigneeName: user.fullName, createdById: 1, description: '',
  status: i ? 'in_progress' : 'done', priority: 'medium', estimateHours: 8,
  dueDate: project.dueDate, ...dates,
}));

export function preview(input: string, init: RequestInit) {
  const url = new URL(input, location.origin);
  const [, , resource, key] = url.pathname.split('/');
  const storageKey = 'vektor:tasks:v1';
  let tasks = initialTasks;
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
    if (Array.isArray(saved)) tasks = saved;
  } catch { /* Start with the sample data when storage is disabled. */ }
  if (init.method && init.method !== 'GET') {
    const index = tasks.findIndex(task => task.id === Number(key));
    if (resource !== 'tasks') return Response.json({ error: 'Только задачи доступны для изменения' }, { status: 403 });
    if (init.method !== 'POST' && index < 0) return Response.json({ error: 'Задача не найдена' }, { status: 404 });
    const body = JSON.parse(String(init.body || '{}'));
    const id = index < 0 ? Math.max(0, ...tasks.map(task => task.id)) + 1 : Number(key);
    const item = { ...initialTasks[0], ...body, id, createdById: user.id, updatedAt: new Date().toISOString() };
    if (init.method === 'DELETE') tasks = tasks.filter(task => task.id !== id);
    else if (init.method === 'POST') tasks = [item, ...tasks];
    else tasks = tasks.map(task => task.id === id ? item : task);
    sessionStorage.setItem(storageKey, JSON.stringify(tasks));
    return Response.json({item, deletedId: id}, {status: init.method === 'POST' ? 201 : 200});
  }
  const doneTasks = tasks.filter(task => task.status === 'done').length;
  const active = [{ status: 'active', count: 1 }];
  if (resource === 'overview') return Response.json({
    kpis: { totalClients: 1, activeClients: 1, activeRevenue: client.annualValue,
      totalProjects: 1, activeProjects: 1, activeBudget: project.budget, totalTasks: tasks.length, doneTasks },
    clientBreakdown: active, projectBreakdown: active, recentActivity: [],
    taskBreakdown: [...new Set(tasks.map(t => t.status))].map(status => ({status, count: tasks.filter(t => t.status === status).length})),
  });
  const records = { clients: [client], projects: [{...project, tasksTotal: tasks.length, tasksDone: doneTasks}], tasks, users: [user] };
  const rows = records[resource as keyof typeof records] ?? [];
  const search = (url.searchParams.get('search') || url.searchParams.get('q') || '').toLowerCase();
  const items = rows.filter(row => JSON.stringify(row).toLowerCase().includes(search)
    && ['status', 'priority'].every(key => {
      const value = url.searchParams.get(key);
      return !value || value === 'all' || Reflect.get(row, key) === value;
    }));
  return Response.json({ items, total: items.length, page: 1, totalPages: 1, pageSize: 10 });
}

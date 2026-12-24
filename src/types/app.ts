import type {
  ClientStatus,
  ProjectPriority,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
  UserRole,
} from '../shared/validation.ts';

export interface DbUserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  department: string;
  createdAt: string;
}

export interface ClientItem {
  id: number;
  name: string;
  industry: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  status: ClientStatus;
  annualValue: number;
  ownerId: number | null;
  ownerName: string | null;
  projectsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectItem {
  id: number;
  code: string;
  title: string;
  description: string;
  clientId: number;
  clientName: string | null;
  leadId: number | null;
  leadName: string | null;
  status: ProjectStatus;
  priority: ProjectPriority;
  budget: number;
  dueDate: string;
  tasksTotal: number;
  tasksDone: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskItem {
  id: number;
  projectId: number;
  projectCode: string | null;
  projectTitle: string | null;
  assigneeId: number | null;
  assigneeName: string | null;
  createdById: number | null;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  estimateHours: number;
  dueDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface TeamUserItem {
  id: number;
  email: string;
  fullName: string;
  role: UserRole;
  department: string;
  createdAt: string;
  assignedTasksCount: number;
  ledProjectsCount: number;
}

export interface AuditLogItem {
  id: number;
  entityType: string;
  entityId: number;
  action: string;
  summary: string;
  createdAt: string;
  actorName: string | null;
  actorEmail: string | null;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface OverviewData {
  kpis: {
    totalClients: number;
    activeClients: number;
    activeRevenue: number;
    totalProjects: number;
    activeProjects: number;
    activeBudget: number;
    totalTasks: number;
    doneTasks: number;
  };
  clientBreakdown: Array<{ status: string; count: number }>;
  projectBreakdown: Array<{ status: string; count: number }>;
  taskBreakdown: Array<{ status: string; count: number }>;
  recentActivity: Array<{
    id: number;
    entityType: string;
    entityId: number;
    action: string;
    summary: string;
    createdAt: string;
    actorName: string | null;
  }>;
}

export interface ClientOption {
  id: number;
  name: string;
  status: string;
}

export interface ProjectOption {
  id: number;
  code: string;
  title: string;
}

export const CLIENT_STATUS_LABELS: Record<ClientStatus, string> = {
  lead: 'Лид',
  active: 'Активный',
  paused: 'На паузе',
  archived: 'В архиве',
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planning: 'Планирование',
  active: 'В работе',
  on_hold: 'Приостановлен',
  completed: 'Завершён',
};

export const PROJECT_PRIORITY_LABELS: Record<ProjectPriority, string> = {
  low: 'Низкий',
  medium: 'Средний',
  high: 'Высокий',
  critical: 'Критический',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  backlog: 'Бэклог',
  in_progress: 'В работе',
  review: 'На проверке',
  done: 'Готово',
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Низкий',
  medium: 'Средний',
  high: 'Высокий',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Администратор',
  member: 'Участник',
};

export function formatCurrencyRub(value: number): string {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatDateRu(isoDateOrTs: string): string {
  if (!isoDateOrTs) return '—';
  const date = new Date(isoDateOrTs);
  if (Number.isNaN(date.getTime())) return isoDateOrTs;
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeRu(isoTs: string): string {
  if (!isoTs) return '—';
  const date = new Date(isoTs);
  if (Number.isNaN(date.getTime())) return isoTs;
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

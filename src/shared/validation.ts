import { z } from 'zod';

export const USER_ROLES = ['admin', 'member'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const CLIENT_STATUSES = ['lead', 'active', 'paused', 'archived'] as const;
export type ClientStatus = (typeof CLIENT_STATUSES)[number];

export const PROJECT_STATUSES = ['planning', 'active', 'on_hold', 'completed'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;
export type ProjectPriority = (typeof PROJECT_PRIORITIES)[number];

export const TASK_STATUSES = ['backlog', 'in_progress', 'review', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ['low', 'medium', 'high'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const projectCodePattern = /^[A-Z]{2,5}-\d{2,5}$/;

export const clientPayloadSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Название компании должно содержать минимум 2 символа')
    .max(120, 'Название компании не должно превышать 120 символов'),
  industry: z
    .string()
    .trim()
    .min(2, 'Укажите отрасль (минимум 2 символа)')
    .max(80, 'Отрасль не должна превышать 80 символов'),
  contactName: z
    .string()
    .trim()
    .min(2, 'Укажите имя контактного лица')
    .max(100, 'Имя контакта не должно превышать 100 символов'),
  contactEmail: z
    .string()
    .trim()
    .email('Введите корректный email контакта')
    .max(140, 'Email слишком длинный'),
  contactPhone: z
    .string()
    .trim()
    .max(32, 'Телефон не должен превышать 32 символа')
    .optional()
    .default(''),
  status: z.enum(CLIENT_STATUSES, {
    error: 'Выберите корректный статус клиента',
  }),
  annualValue: z.coerce
    .number({ error: 'Годовой контракт должен быть числом' })
    .int('Укажите целое число')
    .min(0, 'Сумма не может быть отрицательной')
    .max(500_000_000, 'Сумма превышает допустимый лимит'),
  ownerId: z.coerce.number().int().positive().nullable().optional(),
});

export type ClientPayload = z.infer<typeof clientPayloadSchema>;

export const projectPayloadSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(projectCodePattern, 'Код проекта должен иметь формат вида VK-101'),
  title: z
    .string()
    .trim()
    .min(3, 'Название проекта должно содержать минимум 3 символа')
    .max(140, 'Название проекта не должно превышать 140 символов'),
  description: z
    .string()
    .trim()
    .max(1000, 'Описание не должно превышать 1000 символов')
    .optional()
    .default(''),
  clientId: z.coerce
    .number({ error: 'Выберите клиента из CRM' })
    .int()
    .positive('Выберите клиента из CRM'),
  leadId: z.coerce.number().int().positive().nullable().optional(),
  status: z.enum(PROJECT_STATUSES, {
    error: 'Выберите корректный статус проекта',
  }),
  priority: z.enum(PROJECT_PRIORITIES, {
    error: 'Выберите корректный приоритет',
  }),
  budget: z.coerce
    .number({ error: 'Бюджет должен быть числом' })
    .int('Бюджет должен быть целым числом')
    .min(0, 'Бюджет не может быть отрицательным')
    .max(500_000_000, 'Бюджет превышает допустимый лимит'),
  dueDate: z
    .string()
    .trim()
    .regex(datePattern, 'Укажите дату дедлайна в формате ГГГГ-ММ-ДД'),
});

export type ProjectPayload = z.infer<typeof projectPayloadSchema>;

export const taskPayloadSchema = z.object({
  projectId: z.coerce
    .number({ error: 'Выберите проект' })
    .int()
    .positive('Выберите проект'),
  assigneeId: z.coerce.number().int().positive().nullable().optional(),
  title: z
    .string()
    .trim()
    .min(3, 'Название задачи должно содержать минимум 3 символа')
    .max(160, 'Название задачи не должно превышать 160 символов'),
  description: z
    .string()
    .trim()
    .max(1200, 'Описание не должно превышать 1200 символов')
    .optional()
    .default(''),
  status: z.enum(TASK_STATUSES, {
    error: 'Выберите корректный статус задачи',
  }),
  priority: z.enum(TASK_PRIORITIES, {
    error: 'Выберите корректный приоритет задачи',
  }),
  estimateHours: z.coerce
    .number({ error: 'Оценка часов должна быть числом' })
    .int('Оценка должна быть целым числом')
    .min(1, 'Минимум 1 час')
    .max(500, 'Максимум 500 часов'),
  dueDate: z
    .string()
    .trim()
    .regex(datePattern, 'Укажите срок в формате ГГГГ-ММ-ДД'),
});

export type TaskPayload = z.infer<typeof taskPayloadSchema>;

export const roleUpdateSchema = z.object({
  role: z.enum(USER_ROLES, { error: 'Допустимые роли: admin или member' }),
  department: z
    .string()
    .trim()
    .min(2, 'Укажите отдел (минимум 2 символа)')
    .max(60, 'Название отдела слишком длинное')
    .optional(),
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
  search: z.string().trim().max(100).optional().default(''),
  sortBy: z.string().trim().max(40).optional().default('createdAt'),
  sortDir: z.enum(['asc', 'desc']).optional().default('desc'),
});

export function extractZodFieldErrors(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0] ? String(issue.path[0]) : '_form';
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

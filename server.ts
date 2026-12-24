import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { requireAdmin, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createClientRecord,
  createProjectRecord,
  createTaskRecord,
  deleteClientRecord,
  deleteProjectRecord,
  deleteTaskRecord,
  getDashboardOverview,
  getSchemaCounts,
  getTaskById,
  listAuditLogs,
  listClientOptions,
  listClients,
  listProjectOptions,
  listProjects,
  listTasks,
  listTeamUsers,
  updateClientRecord,
  updateProjectRecord,
  updateTaskRecord,
  updateUserRoleAndDepartment,
} from './src/db/queries.ts';
import {
  CLIENT_STATUSES,
  clientPayloadSchema,
  extractZodFieldErrors,
  paginationQuerySchema,
  PROJECT_PRIORITIES,
  PROJECT_STATUSES,
  projectPayloadSchema,
  roleUpdateSchema,
  TASK_PRIORITIES,
  TASK_STATUSES,
  taskPayloadSchema,
} from './src/shared/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

function parsePositiveId(raw: string | undefined): number | null {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

// Current authenticated user + RBAC role
app.get('/api/me', requireAuth, (req: AuthRequest, res) => {
  res.json({
    user: req.dbUser,
  });
});

// Dashboard KPIs & recent activity
app.get('/api/overview', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const overview = await getDashboardOverview();
    res.json(overview);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    res.status(500).json({ error: message });
  }
});

// Clients (CRM) endpoints
app.get('/api/clients', requireAuth, async (req: AuthRequest, res) => {
  try {
    const paging = paginationQuerySchema.safeParse(req.query);
    if (!paging.success) {
      res.status(400).json({ error: 'Некорректные параметры пагинации' });
      return;
    }
    const rawStatus = typeof req.query.status === 'string' ? req.query.status : 'all';
    const status =
      rawStatus === 'all' || (CLIENT_STATUSES as readonly string[]).includes(rawStatus)
        ? (rawStatus as (typeof CLIENT_STATUSES)[number] | 'all')
        : 'all';

    const result = await listClients({
      ...paging.data,
      status,
    });
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    res.status(500).json({ error: message });
  }
});

app.get('/api/clients/options', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const options = await listClientOptions();
    res.json({ items: options });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    res.status(500).json({ error: message });
  }
});

app.post('/api/clients', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const parsed = clientPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Проверьте правильность заполнения формы',
      fieldErrors: extractZodFieldErrors(parsed.error),
    });
    return;
  }
  try {
    const created = await createClientRecord(parsed.data, req.dbUser!.id);
    res.status(201).json({ item: created });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/clients/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Некорректный идентификатор клиента' });
    return;
  }
  const parsed = clientPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Проверьте правильность заполнения формы',
      fieldErrors: extractZodFieldErrors(parsed.error),
    });
    return;
  }
  try {
    const updated = await updateClientRecord(id, parsed.data, req.dbUser!.id);
    if (!updated) {
      res.status(404).json({ error: 'Клиент не найден' });
      return;
    }
    res.json({ item: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/clients/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Некорректный идентификатор клиента' });
    return;
  }
  try {
    const deleted = await deleteClientRecord(id, req.dbUser!.id);
    if (!deleted) {
      res.status(404).json({ error: 'Клиент не найден' });
      return;
    }
    res.json({ deletedId: deleted.id });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    res.status(500).json({ error: message });
  }
});

// Projects endpoints
app.get('/api/projects', requireAuth, async (req: AuthRequest, res) => {
  try {
    const paging = paginationQuerySchema.safeParse(req.query);
    if (!paging.success) {
      res.status(400).json({ error: 'Некорректные параметры пагинации' });
      return;
    }
    const rawStatus = typeof req.query.status === 'string' ? req.query.status : 'all';
    const status =
      rawStatus === 'all' || (PROJECT_STATUSES as readonly string[]).includes(rawStatus)
        ? (rawStatus as (typeof PROJECT_STATUSES)[number] | 'all')
        : 'all';

    const rawPriority = typeof req.query.priority === 'string' ? req.query.priority : 'all';
    const priority =
      rawPriority === 'all' || (PROJECT_PRIORITIES as readonly string[]).includes(rawPriority)
        ? (rawPriority as (typeof PROJECT_PRIORITIES)[number] | 'all')
        : 'all';

    const clientId =
      typeof req.query.clientId === 'string' && req.query.clientId !== 'all'
        ? parsePositiveId(req.query.clientId) ?? undefined
        : undefined;

    const result = await listProjects({
      ...paging.data,
      status,
      priority,
      clientId,
    });
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    res.status(500).json({ error: message });
  }
});

app.get('/api/projects/options', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const options = await listProjectOptions();
    res.json({ items: options });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    res.status(500).json({ error: message });
  }
});

app.post('/api/projects', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const parsed = projectPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Проверьте правильность заполнения формы',
      fieldErrors: extractZodFieldErrors(parsed.error),
    });
    return;
  }
  try {
    const created = await createProjectRecord(parsed.data, req.dbUser!.id);
    res.status(201).json({ item: created });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    const statusCode = message.includes('уже существует') ? 409 : 500;
    res.status(statusCode).json({ error: message });
  }
});

app.patch('/api/projects/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Некорректный идентификатор проекта' });
    return;
  }
  const parsed = projectPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Проверьте правильность заполнения формы',
      fieldErrors: extractZodFieldErrors(parsed.error),
    });
    return;
  }
  try {
    const updated = await updateProjectRecord(id, parsed.data, req.dbUser!.id);
    if (!updated) {
      res.status(404).json({ error: 'Проект не найден' });
      return;
    }
    res.json({ item: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    const statusCode = message.includes('уже существует') ? 409 : 500;
    res.status(statusCode).json({ error: message });
  }
});

app.delete('/api/projects/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Некорректный идентификатор проекта' });
    return;
  }
  try {
    const deleted = await deleteProjectRecord(id, req.dbUser!.id);
    if (!deleted) {
      res.status(404).json({ error: 'Проект не найден' });
      return;
    }
    res.json({ deletedId: deleted.id });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    res.status(500).json({ error: message });
  }
});

// Tasks endpoints (RBAC: admin has full access, member can create and edit/delete own or assigned tasks)
app.get('/api/tasks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const paging = paginationQuerySchema.safeParse(req.query);
    if (!paging.success) {
      res.status(400).json({ error: 'Некорректные параметры пагинации' });
      return;
    }
    const rawStatus = typeof req.query.status === 'string' ? req.query.status : 'all';
    const status =
      rawStatus === 'all' || (TASK_STATUSES as readonly string[]).includes(rawStatus)
        ? (rawStatus as (typeof TASK_STATUSES)[number] | 'all')
        : 'all';

    const rawPriority = typeof req.query.priority === 'string' ? req.query.priority : 'all';
    const priority =
      rawPriority === 'all' || (TASK_PRIORITIES as readonly string[]).includes(rawPriority)
        ? (rawPriority as (typeof TASK_PRIORITIES)[number] | 'all')
        : 'all';

    const projectId =
      typeof req.query.projectId === 'string' && req.query.projectId !== 'all'
        ? parsePositiveId(req.query.projectId) ?? undefined
        : undefined;

    const assigneeId =
      typeof req.query.assigneeId === 'string' && req.query.assigneeId !== 'all'
        ? req.query.assigneeId === 'me'
          ? req.dbUser!.id
          : parsePositiveId(req.query.assigneeId) ?? undefined
        : undefined;

    const result = await listTasks({
      ...paging.data,
      status,
      priority,
      projectId,
      assigneeId,
    });
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    res.status(500).json({ error: message });
  }
});

app.post('/api/tasks', requireAuth, async (req: AuthRequest, res) => {
  const parsed = taskPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Проверьте правильность заполнения формы',
      fieldErrors: extractZodFieldErrors(parsed.error),
    });
    return;
  }
  try {
    const created = await createTaskRecord(parsed.data, req.dbUser!.id);
    res.status(201).json({ item: created });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/tasks/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Некорректный идентификатор задачи' });
    return;
  }

  try {
    const existing = await getTaskById(id);
    if (!existing) {
      res.status(404).json({ error: 'Задача не найдена' });
      return;
    }

    const currentUser = req.dbUser!;
    const isOwnerOrAssignee =
      existing.assigneeId === currentUser.id || existing.createdById === currentUser.id;
    if (currentUser.role !== 'admin' && !isOwnerOrAssignee) {
      res.status(403).json({
        error:
          'Недостаточно прав: участник может изменять только назначенные ему или созданные им задачи',
      });
      return;
    }

    const parsed = taskPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Проверьте правильность заполнения формы',
        fieldErrors: extractZodFieldErrors(parsed.error),
      });
      return;
    }

    const updated = await updateTaskRecord(id, parsed.data, currentUser.id);
    res.json({ item: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/tasks/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Некорректный идентификатор задачи' });
    return;
  }

  try {
    const existing = await getTaskById(id);
    if (!existing) {
      res.status(404).json({ error: 'Задача не найдена' });
      return;
    }

    const currentUser = req.dbUser!;
    if (currentUser.role !== 'admin' && existing.createdById !== currentUser.id) {
      res.status(403).json({
        error: 'Недостаточно прав: удалять задачи может только администратор или автор задачи',
      });
      return;
    }

    const deleted = await deleteTaskRecord(id, currentUser.id);
    res.json({ deletedId: deleted?.id });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    res.status(500).json({ error: message });
  }
});

// Team & RBAC endpoints
app.get('/api/users', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const team = await listTeamUsers();
    res.json({ items: team });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/users/:id/role', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const targetId = parsePositiveId(req.params.id);
  if (!targetId) {
    res.status(400).json({ error: 'Некорректный идентификатор пользователя' });
    return;
  }

  const parsed = roleUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Проверьте корректность роли и отдела',
      fieldErrors: extractZodFieldErrors(parsed.error),
    });
    return;
  }

  try {
    const outcome = await updateUserRoleAndDepartment(
      targetId,
      parsed.data.role,
      parsed.data.department,
      req.dbUser!.id,
    );

    if (outcome.status === 'not_found') {
      res.status(404).json({ error: 'Пользователь не найден' });
      return;
    }
    if (outcome.status === 'last_admin') {
      res.status(409).json({
        error: 'Нельзя понизить последнего администратора системы',
      });
      return;
    }
    res.json({ item: outcome.user });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    res.status(500).json({ error: message });
  }
});

// Audit logs (admin only)
app.get('/api/audit-logs', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const paging = paginationQuerySchema.safeParse(req.query);
    if (!paging.success) {
      res.status(400).json({ error: 'Некорректные параметры пагинации' });
      return;
    }
    const entityType =
      typeof req.query.entityType === 'string' ? req.query.entityType : 'all';
    const result = await listAuditLogs({
      page: paging.data.page,
      pageSize: paging.data.pageSize,
      entityType,
    });
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    res.status(500).json({ error: message });
  }
});

// Live relational schema stats
app.get('/api/schema-summary', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const counts = await getSchemaCounts();
    res.json({ counts });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка сервера';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '127.0.0.1', () => {
    console.log(`Vektor server listening on http://127.0.0.1:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

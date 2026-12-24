import { and, asc, count, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { activityLogs, clients, projects, tasks, users } from './schema.ts';
import type {
  ClientPayload,
  ClientStatus,
  ProjectPayload,
  ProjectPriority,
  ProjectStatus,
  TaskPayload,
  TaskPriority,
  TaskStatus,
  UserRole,
} from '../shared/validation.ts';

export type DbUser = typeof users.$inferSelect;

const OWNER_UID = process.env.FIREBASE_OWNER_UID;

async function seedWorkspaceIfEmpty(adminId: number): Promise<void> {
  const existingClients = await db.select({ total: count() }).from(clients);
  if ((existingClients[0]?.total ?? 0) > 0) {
    return;
  }

  const teamSeeds = await db
    .insert(users)
    .values([
      {
        uid: 'seed-member-alina',
        email: 'alina.k@vektor-crm.local',
        fullName: 'Алина Ковалёва',
        role: 'member',
        department: 'Продукт и дизайн',
      },
      {
        uid: 'seed-member-timur',
        email: 'timur.b@vektor-crm.local',
        fullName: 'Тимур Белов',
        role: 'member',
        department: 'Backend-разработка',
      },
      {
        uid: 'seed-member-denis',
        email: 'denis.r@vektor-crm.local',
        fullName: 'Денис Романов',
        role: 'member',
        department: 'Клиентский сервис',
      },
    ])
    .onConflictDoNothing()
    .returning();

  const alinaId = teamSeeds[0]?.id ?? adminId;
  const timurId = teamSeeds[1]?.id ?? adminId;
  const denisId = teamSeeds[2]?.id ?? adminId;

  const insertedClients = await db
    .insert(clients)
    .values([
      {
        name: 'СеверЛогистик Групп',
        industry: 'Логистика и транспорт',
        contactName: 'Ольга Смирнова',
        contactEmail: 'o.smirnova@example.com',
        contactPhone: '+1 202 555 0142',
        status: 'active',
        annualValue: 4200000,
        ownerId: adminId,
      },
      {
        name: 'ФинТех Платформа «Авангард»',
        industry: 'Финансовые технологии',
        contactName: 'Дмитрий Волков',
        contactEmail: 'volkov@example.com',
        contactPhone: '+1 202 555 0142',
        status: 'active',
        annualValue: 6800000,
        ownerId: adminId,
      },
      {
        name: 'МедДиагностика Плюс',
        industry: 'Здравоохранение',
        contactName: 'Елена Морозова',
        contactEmail: 'morozova@example.com',
        contactPhone: '+1 202 555 0142',
        status: 'lead',
        annualValue: 2150000,
        ownerId: denisId,
      },
      {
        name: 'ТехноСнаб Ритейл',
        industry: 'Оптовая торговля',
        contactName: 'Алексей Орлов',
        contactEmail: 'a.orlov@example.com',
        contactPhone: '+1 202 555 0142',
        status: 'paused',
        annualValue: 1650000,
        ownerId: alinaId,
      },
      {
        name: 'ЭнергоСеть Автоматизация',
        industry: 'Промышленность и энергетика',
        contactName: 'Сергей Никитин',
        contactEmail: 'nikitin@example.com',
        contactPhone: '+1 202 555 0142',
        status: 'active',
        annualValue: 5400000,
        ownerId: adminId,
      },
    ])
    .returning();

  const [c1, c2, c3, c4, c5] = insertedClients;

  const insertedProjects = await db
    .insert(projects)
    .values([
      {
        code: 'VK-101',
        title: 'Портал диспетчеризации автопарка',
        description: 'Веб-кабинет мониторинга рейсов, маршрутов и SLA доставки для 120 логистов.',
        clientId: c1.id,
        leadId: adminId,
        status: 'active',
        priority: 'high',
        budget: 2400000,
        dueDate: '2027-02-15',
      },
      {
        code: 'VK-102',
        title: 'Модуль скоринга корпоративных заявок',
        description: 'Интеграция с внешними реестрами, аудит решений и ролевой доступ к отчётам.',
        clientId: c2.id,
        leadId: timurId,
        status: 'active',
        priority: 'critical',
        budget: 3900000,
        dueDate: '2027-01-28',
      },
      {
        code: 'VK-103',
        title: 'Система записи пациентов в клиники',
        description: 'Онлайн-расписание врачей, напоминания и синхронизация слотов по филиалам.',
        clientId: c3.id,
        leadId: alinaId,
        status: 'planning',
        priority: 'medium',
        budget: 1450000,
        dueDate: '2027-03-30',
      },
      {
        code: 'VK-104',
        title: 'B2B-кабинет оптовых заказов',
        description: 'Каталог остатков, индивидуальные прайс-листы и выгрузка закрывающих документов.',
        clientId: c4.id,
        leadId: denisId,
        status: 'on_hold',
        priority: 'low',
        budget: 980000,
        dueDate: '2027-04-12',
      },
      {
        code: 'VK-105',
        title: 'Реестр регламентного обслуживания',
        description: 'Контроль инспекций подстанций, графики выездов и фотоотчёты бригад.',
        clientId: c5.id,
        leadId: adminId,
        status: 'active',
        priority: 'high',
        budget: 3100000,
        dueDate: '2027-02-28',
      },
      {
        code: 'VK-106',
        title: 'Миграция отчётности в PostgreSQL',
        description: 'Оптимизация индексов, перенос витрин аналитики и настройка резервного копирования.',
        clientId: c2.id,
        leadId: timurId,
        status: 'completed',
        priority: 'medium',
        budget: 1200000,
        dueDate: '2026-12-10',
      },
    ])
    .returning();

  const [p1, p2, p3, p4, p5, p6] = insertedProjects;

  await db.insert(tasks).values([
    {
      projectId: p1.id,
      assigneeId: timurId,
      createdById: adminId,
      title: 'Спроектировать индексы таблицы рейсов и путевых листов',
      description: 'Добавить составной индекс по status и due_date для ускорения фильтрации диспетчера.',
      status: 'done',
      priority: 'high',
      estimateHours: 8,
      dueDate: '2026-12-20',
    },
    {
      projectId: p1.id,
      assigneeId: alinaId,
      createdById: adminId,
      title: 'Сверстать таблицу активных рейсов с серверной пагинацией',
      description: 'Поддержать сортировку по дате отправления и фильтр по регионам.',
      status: 'in_progress',
      priority: 'high',
      estimateHours: 14,
      dueDate: '2026-12-26',
    },
    {
      projectId: p2.id,
      assigneeId: timurId,
      createdById: adminId,
      title: 'Настроить ролевую модель проверки заявок (RBAC)',
      description: 'Разделить права андеррайтера и старшего риск-менеджера на уровне API.',
      status: 'review',
      priority: 'high',
      estimateHours: 12,
      dueDate: '2026-12-22',
    },
    {
      projectId: p2.id,
      assigneeId: adminId,
      createdById: adminId,
      title: 'Добавить Zod-валидацию анкеты заёмщика на клиенте и сервере',
      description: 'Единая схема проверки ИНН, суммы лимита и контактных данных.',
      status: 'in_progress',
      priority: 'high',
      estimateHours: 6,
      dueDate: '2026-12-24',
    },
    {
      projectId: p3.id,
      assigneeId: alinaId,
      createdById: alinaId,
      title: 'Прототипировать сетку слотов записи в клинику',
      description: 'Учитывать буфер 15 минут между приёмами и отмену записи.',
      status: 'backlog',
      priority: 'medium',
      estimateHours: 10,
      dueDate: '2027-01-12',
    },
    {
      projectId: p4.id,
      assigneeId: denisId,
      createdById: denisId,
      title: 'Согласовать формат импорта прайс-листов из 1С',
      description: 'Ожидается подтверждение полей номенклатуры от клиента.',
      status: 'backlog',
      priority: 'low',
      estimateHours: 5,
      dueDate: '2027-01-20',
    },
    {
      projectId: p5.id,
      assigneeId: adminId,
      createdById: adminId,
      title: 'Реализовать журнал инспекций с привязкой к объектам',
      description: 'Связать чек-листы проверок с проектами и ответственными инженерами.',
      status: 'in_progress',
      priority: 'high',
      estimateHours: 16,
      dueDate: '2027-01-08',
    },
    {
      projectId: p5.id,
      assigneeId: timurId,
      createdById: adminId,
      title: 'Настроить аудит-лог изменений статусов оборудования',
      description: 'Фиксировать автора изменения, время и предыдущее состояние.',
      status: 'review',
      priority: 'medium',
      estimateHours: 9,
      dueDate: '2027-01-05',
    },
    {
      projectId: p6.id,
      assigneeId: timurId,
      createdById: adminId,
      title: 'Провести нагрузочное тестирование SQL-запросов аналитики',
      description: 'Проверить планы выполнения EXPLAIN ANALYZE на 500k записей.',
      status: 'done',
      priority: 'medium',
      estimateHours: 8,
      dueDate: '2026-12-08',
    },
  ]);

  await db.insert(activityLogs).values([
    {
      actorId: adminId,
      entityType: 'client',
      entityId: c2.id,
      action: 'create',
      summary: 'Добавлен клиент «ФинТех Платформа „Авангард“» (контракт 6 800 000 ₽)',
    },
    {
      actorId: adminId,
      entityType: 'project',
      entityId: p2.id,
      action: 'create',
      summary: 'Открыт проект VK-102 «Модуль скоринга корпоративных заявок»',
    },
    {
      actorId: adminId,
      entityType: 'project',
      entityId: p6.id,
      action: 'update',
      summary: 'Проект VK-106 «Миграция отчётности в PostgreSQL» переведён в статус Завершён',
    },
  ]);
}

export async function getOrCreateDbUser(input: {
  uid: string;
  email: string;
  fullName: string;
}): Promise<DbUser> {
  try {
    const existing = await db.select().from(users).where(eq(users.uid, input.uid)).limit(1);
    if (existing[0]) {
      const updated = await db
        .update(users)
        .set({
          email: input.email,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing[0].id))
        .returning();
      await seedWorkspaceIfEmpty(updated[0].id);
      return updated[0];
    }

    const assignedRole: UserRole = OWNER_UID && input.uid === OWNER_UID ? 'admin' : 'member';

    const inserted = await db
      .insert(users)
      .values({
        uid: input.uid,
        email: input.email,
        fullName: input.fullName,
        role: assignedRole,
        department: assignedRole === 'admin' ? 'Руководство и архитектура' : 'Разработка',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: input.email,
          updatedAt: new Date(),
        },
      })
      .returning();

    const user = inserted[0];
    await seedWorkspaceIfEmpty(user.id);
    return user;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Не удалось синхронизировать профиль пользователя.', { cause: error });
  }
}

export async function getDashboardOverview() {
  try {
    const [clientStats, projectStats, taskStats, totalRevenue, activeBudgets, recentLogs] =
      await Promise.all([
        db
          .select({
            status: clients.status,
            count: count(),
          })
          .from(clients)
          .groupBy(clients.status),
        db
          .select({
            status: projects.status,
            count: count(),
          })
          .from(projects)
          .groupBy(projects.status),
        db
          .select({
            status: tasks.status,
            count: count(),
          })
          .from(tasks)
          .groupBy(tasks.status),
        db
          .select({
            total: sql<number>`coalesce(sum(${clients.annualValue}), 0)::int`,
          })
          .from(clients)
          .where(eq(clients.status, 'active')),
        db
          .select({
            total: sql<number>`coalesce(sum(${projects.budget}), 0)::int`,
          })
          .from(projects)
          .where(eq(projects.status, 'active')),
        db
          .select({
            id: activityLogs.id,
            entityType: activityLogs.entityType,
            entityId: activityLogs.entityId,
            action: activityLogs.action,
            summary: activityLogs.summary,
            createdAt: activityLogs.createdAt,
            actorName: users.fullName,
          })
          .from(activityLogs)
          .leftJoin(users, eq(activityLogs.actorId, users.id))
          .orderBy(desc(activityLogs.createdAt))
          .limit(6),
      ]);

    const sumCounts = (rows: Array<{ status: string; count: number }>) =>
      rows.reduce((acc, row) => acc + Number(row.count), 0);

    const activeClientsCount =
      clientStats.find((r) => r.status === 'active')?.count ?? 0;
    const activeProjectsCount =
      projectStats.find((r) => r.status === 'active')?.count ?? 0;
    const doneTasksCount = taskStats.find((r) => r.status === 'done')?.count ?? 0;
    const totalTasksCount = sumCounts(taskStats);

    return {
      kpis: {
        totalClients: sumCounts(clientStats),
        activeClients: Number(activeClientsCount),
        activeRevenue: totalRevenue[0]?.total ?? 0,
        totalProjects: sumCounts(projectStats),
        activeProjects: Number(activeProjectsCount),
        activeBudget: activeBudgets[0]?.total ?? 0,
        totalTasks: totalTasksCount,
        doneTasks: Number(doneTasksCount),
      },
      clientBreakdown: clientStats.map((r) => ({ status: r.status, count: Number(r.count) })),
      projectBreakdown: projectStats.map((r) => ({ status: r.status, count: Number(r.count) })),
      taskBreakdown: taskStats.map((r) => ({ status: r.status, count: Number(r.count) })),
      recentActivity: recentLogs,
    };
  } catch (error) {
    console.error('Failed to fetch dashboard overview:', error);
    throw new Error('Ошибка загрузки сводной статистики.', { cause: error });
  }
}

export async function listClients(params: {
  page: number;
  pageSize: number;
  search: string;
  status?: ClientStatus | 'all';
  sortBy: string;
  sortDir: 'asc' | 'desc';
}) {
  try {
    const conditions = [];
    if (params.status && params.status !== 'all') {
      conditions.push(eq(clients.status, params.status));
    }
    if (params.search) {
      const pattern = `%${params.search}%`;
      conditions.push(
        or(
          ilike(clients.name, pattern),
          ilike(clients.industry, pattern),
          ilike(clients.contactName, pattern),
          ilike(clients.contactEmail, pattern),
        ),
      );
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const orderColumn =
      params.sortBy === 'name'
        ? clients.name
        : params.sortBy === 'annualValue'
          ? clients.annualValue
          : params.sortBy === 'status'
            ? clients.status
            : clients.createdAt;
    const orderExpr = params.sortDir === 'asc' ? asc(orderColumn) : desc(orderColumn);

    const [totalRow, rows] = await Promise.all([
      db.select({ total: count() }).from(clients).where(whereClause),
      db
        .select({
          id: clients.id,
          name: clients.name,
          industry: clients.industry,
          contactName: clients.contactName,
          contactEmail: clients.contactEmail,
          contactPhone: clients.contactPhone,
          status: clients.status,
          annualValue: clients.annualValue,
          ownerId: clients.ownerId,
          ownerName: users.fullName,
          createdAt: clients.createdAt,
          updatedAt: clients.updatedAt,
          projectsCount: sql<number>`(select count(*)::int from projects p where p.client_id = ${clients.id})`,
        })
        .from(clients)
        .leftJoin(users, eq(clients.ownerId, users.id))
        .where(whereClause)
        .orderBy(orderExpr, desc(clients.id))
        .limit(params.pageSize)
        .offset((params.page - 1) * params.pageSize),
    ]);

    const total = Number(totalRow[0]?.total ?? 0);
    return {
      items: rows,
      total,
      page: params.page,
      pageSize: params.pageSize,
      totalPages: Math.max(1, Math.ceil(total / params.pageSize)),
    };
  } catch (error) {
    console.error('Failed to list clients:', error);
    throw new Error('Не удалось загрузить список клиентов.', { cause: error });
  }
}

export async function listClientOptions() {
  try {
    return await db
      .select({ id: clients.id, name: clients.name, status: clients.status })
      .from(clients)
      .orderBy(asc(clients.name));
  } catch (error) {
    console.error('Failed to list client options:', error);
    throw new Error('Не удалось загрузить справочник клиентов.', { cause: error });
  }
}

export async function createClientRecord(payload: ClientPayload, actorId: number) {
  try {
    const [created] = await db
      .insert(clients)
      .values({
        name: payload.name,
        industry: payload.industry,
        contactName: payload.contactName,
        contactEmail: payload.contactEmail,
        contactPhone: payload.contactPhone ?? '',
        status: payload.status,
        annualValue: payload.annualValue,
        ownerId: payload.ownerId ?? actorId,
      })
      .returning();

    await db.insert(activityLogs).values({
      actorId,
      entityType: 'client',
      entityId: created.id,
      action: 'create',
      summary: `Создан клиент «${created.name}»`,
    });

    return created;
  } catch (error) {
    console.error('Failed to create client:', error);
    throw new Error('Не удалось создать карточку клиента.', { cause: error });
  }
}

export async function updateClientRecord(
  id: number,
  payload: ClientPayload,
  actorId: number,
) {
  try {
    const [updated] = await db
      .update(clients)
      .set({
        name: payload.name,
        industry: payload.industry,
        contactName: payload.contactName,
        contactEmail: payload.contactEmail,
        contactPhone: payload.contactPhone ?? '',
        status: payload.status,
        annualValue: payload.annualValue,
        ownerId: payload.ownerId ?? null,
        updatedAt: new Date(),
      })
      .where(eq(clients.id, id))
      .returning();

    if (!updated) return null;

    await db.insert(activityLogs).values({
      actorId,
      entityType: 'client',
      entityId: updated.id,
      action: 'update',
      summary: `Обновлён клиент «${updated.name}»`,
    });

    return updated;
  } catch (error) {
    console.error('Failed to update client:', error);
    throw new Error('Не удалось обновить карточку клиента.', { cause: error });
  }
}

export async function deleteClientRecord(id: number, actorId: number) {
  try {
    const [deleted] = await db
      .delete(clients)
      .where(eq(clients.id, id))
      .returning();
    if (!deleted) return null;

    await db.insert(activityLogs).values({
      actorId,
      entityType: 'client',
      entityId: deleted.id,
      action: 'delete',
      summary: `Удалён клиент «${deleted.name}»`,
    });

    return deleted;
  } catch (error) {
    console.error('Failed to delete client:', error);
    throw new Error('Не удалось удалить клиента.', { cause: error });
  }
}

export async function listProjects(params: {
  page: number;
  pageSize: number;
  search: string;
  status?: ProjectStatus | 'all';
  priority?: ProjectPriority | 'all';
  clientId?: number;
  sortBy: string;
  sortDir: 'asc' | 'desc';
}) {
  try {
    const conditions = [];
    if (params.status && params.status !== 'all') {
      conditions.push(eq(projects.status, params.status));
    }
    if (params.priority && params.priority !== 'all') {
      conditions.push(eq(projects.priority, params.priority));
    }
    if (params.clientId) {
      conditions.push(eq(projects.clientId, params.clientId));
    }
    if (params.search) {
      const pattern = `%${params.search}%`;
      conditions.push(
        or(
          ilike(projects.code, pattern),
          ilike(projects.title, pattern),
          ilike(projects.description, pattern),
          ilike(clients.name, pattern),
        ),
      );
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const orderColumn =
      params.sortBy === 'budget'
        ? projects.budget
        : params.sortBy === 'dueDate'
          ? projects.dueDate
          : params.sortBy === 'title'
            ? projects.title
            : projects.createdAt;
    const orderExpr = params.sortDir === 'asc' ? asc(orderColumn) : desc(orderColumn);

    const [totalRow, rows] = await Promise.all([
      db
        .select({ total: count() })
        .from(projects)
        .leftJoin(clients, eq(projects.clientId, clients.id))
        .where(whereClause),
      db
        .select({
          id: projects.id,
          code: projects.code,
          title: projects.title,
          description: projects.description,
          clientId: projects.clientId,
          clientName: clients.name,
          leadId: projects.leadId,
          leadName: users.fullName,
          status: projects.status,
          priority: projects.priority,
          budget: projects.budget,
          dueDate: projects.dueDate,
          createdAt: projects.createdAt,
          updatedAt: projects.updatedAt,
          tasksTotal: sql<number>`(select count(*)::int from tasks t where t.project_id = ${projects.id})`,
          tasksDone: sql<number>`(select count(*)::int from tasks t where t.project_id = ${projects.id} and t.status = 'done')`,
        })
        .from(projects)
        .leftJoin(clients, eq(projects.clientId, clients.id))
        .leftJoin(users, eq(projects.leadId, users.id))
        .where(whereClause)
        .orderBy(orderExpr, desc(projects.id))
        .limit(params.pageSize)
        .offset((params.page - 1) * params.pageSize),
    ]);

    const total = Number(totalRow[0]?.total ?? 0);
    return {
      items: rows,
      total,
      page: params.page,
      pageSize: params.pageSize,
      totalPages: Math.max(1, Math.ceil(total / params.pageSize)),
    };
  } catch (error) {
    console.error('Failed to list projects:', error);
    throw new Error('Не удалось загрузить список проектов.', { cause: error });
  }
}

export async function listProjectOptions() {
  try {
    return await db
      .select({ id: projects.id, code: projects.code, title: projects.title })
      .from(projects)
      .orderBy(asc(projects.code));
  } catch (error) {
    console.error('Failed to list project options:', error);
    throw new Error('Не удалось загрузить список проектов.', { cause: error });
  }
}

export async function createProjectRecord(payload: ProjectPayload, actorId: number) {
  try {
    const [created] = await db
      .insert(projects)
      .values({
        code: payload.code,
        title: payload.title,
        description: payload.description ?? '',
        clientId: payload.clientId,
        leadId: payload.leadId ?? actorId,
        status: payload.status,
        priority: payload.priority,
        budget: payload.budget,
        dueDate: payload.dueDate,
      })
      .returning();

    await db.insert(activityLogs).values({
      actorId,
      entityType: 'project',
      entityId: created.id,
      action: 'create',
      summary: `Создан проект ${created.code} «${created.title}»`,
    });

    return created;
  } catch (error) {
    console.error('Failed to create project:', error);
    const msg =
      error instanceof Error && error.message.includes('projects_code_unique')
        ? 'Проект с таким кодом уже существует.'
        : 'Не удалось создать проект.';
    throw new Error(msg, { cause: error });
  }
}

export async function updateProjectRecord(
  id: number,
  payload: ProjectPayload,
  actorId: number,
) {
  try {
    const [updated] = await db
      .update(projects)
      .set({
        code: payload.code,
        title: payload.title,
        description: payload.description ?? '',
        clientId: payload.clientId,
        leadId: payload.leadId ?? null,
        status: payload.status,
        priority: payload.priority,
        budget: payload.budget,
        dueDate: payload.dueDate,
        updatedAt: new Date(),
      })
      .where(eq(projects.id, id))
      .returning();

    if (!updated) return null;

    await db.insert(activityLogs).values({
      actorId,
      entityType: 'project',
      entityId: updated.id,
      action: 'update',
      summary: `Обновлён проект ${updated.code} «${updated.title}»`,
    });

    return updated;
  } catch (error) {
    console.error('Failed to update project:', error);
    const msg =
      error instanceof Error && error.message.includes('projects_code_unique')
        ? 'Проект с таким кодом уже существует.'
        : 'Не удалось обновить проект.';
    throw new Error(msg, { cause: error });
  }
}

export async function deleteProjectRecord(id: number, actorId: number) {
  try {
    const [deleted] = await db
      .delete(projects)
      .where(eq(projects.id, id))
      .returning();
    if (!deleted) return null;

    await db.insert(activityLogs).values({
      actorId,
      entityType: 'project',
      entityId: deleted.id,
      action: 'delete',
      summary: `Удалён проект ${deleted.code} «${deleted.title}»`,
    });

    return deleted;
  } catch (error) {
    console.error('Failed to delete project:', error);
    throw new Error('Не удалось удалить проект.', { cause: error });
  }
}

export async function listTasks(params: {
  page: number;
  pageSize: number;
  search: string;
  status?: TaskStatus | 'all';
  priority?: TaskPriority | 'all';
  projectId?: number;
  assigneeId?: number;
  sortBy: string;
  sortDir: 'asc' | 'desc';
}) {
  try {
    const conditions = [];
    if (params.status && params.status !== 'all') {
      conditions.push(eq(tasks.status, params.status));
    }
    if (params.priority && params.priority !== 'all') {
      conditions.push(eq(tasks.priority, params.priority));
    }
    if (params.projectId) {
      conditions.push(eq(tasks.projectId, params.projectId));
    }
    if (params.assigneeId) {
      conditions.push(eq(tasks.assigneeId, params.assigneeId));
    }
    if (params.search) {
      const pattern = `%${params.search}%`;
      conditions.push(
        or(
          ilike(tasks.title, pattern),
          ilike(tasks.description, pattern),
          ilike(projects.code, pattern),
          ilike(projects.title, pattern),
        ),
      );
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const orderColumn =
      params.sortBy === 'dueDate'
        ? tasks.dueDate
        : params.sortBy === 'estimateHours'
          ? tasks.estimateHours
          : tasks.createdAt;
    const orderExpr = params.sortDir === 'asc' ? asc(orderColumn) : desc(orderColumn);

    const [totalRow, rows] = await Promise.all([
      db
        .select({ total: count() })
        .from(tasks)
        .leftJoin(projects, eq(tasks.projectId, projects.id))
        .where(whereClause),
      db
        .select({
          id: tasks.id,
          projectId: tasks.projectId,
          projectCode: projects.code,
          projectTitle: projects.title,
          assigneeId: tasks.assigneeId,
          assigneeName: users.fullName,
          createdById: tasks.createdById,
          title: tasks.title,
          description: tasks.description,
          status: tasks.status,
          priority: tasks.priority,
          estimateHours: tasks.estimateHours,
          dueDate: tasks.dueDate,
          createdAt: tasks.createdAt,
          updatedAt: tasks.updatedAt,
        })
        .from(tasks)
        .leftJoin(projects, eq(tasks.projectId, projects.id))
        .leftJoin(users, eq(tasks.assigneeId, users.id))
        .where(whereClause)
        .orderBy(orderExpr, desc(tasks.id))
        .limit(params.pageSize)
        .offset((params.page - 1) * params.pageSize),
    ]);

    const total = Number(totalRow[0]?.total ?? 0);
    return {
      items: rows,
      total,
      page: params.page,
      pageSize: params.pageSize,
      totalPages: Math.max(1, Math.ceil(total / params.pageSize)),
    };
  } catch (error) {
    console.error('Failed to list tasks:', error);
    throw new Error('Не удалось загрузить список задач.', { cause: error });
  }
}

export async function getTaskById(id: number) {
  try {
    const rows = await db.select().from(tasks).where(eq(tasks.id, id)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Failed to fetch task:', error);
    throw new Error('Не удалось получить задачу.', { cause: error });
  }
}

export async function createTaskRecord(payload: TaskPayload, actorId: number) {
  try {
    const [created] = await db
      .insert(tasks)
      .values({
        projectId: payload.projectId,
        assigneeId: payload.assigneeId ?? actorId,
        createdById: actorId,
        title: payload.title,
        description: payload.description ?? '',
        status: payload.status,
        priority: payload.priority,
        estimateHours: payload.estimateHours,
        dueDate: payload.dueDate,
      })
      .returning();

    await db.insert(activityLogs).values({
      actorId,
      entityType: 'task',
      entityId: created.id,
      action: 'create',
      summary: `Создана задача «${created.title}»`,
    });

    return created;
  } catch (error) {
    console.error('Failed to create task:', error);
    throw new Error('Не удалось создать задачу.', { cause: error });
  }
}

export async function updateTaskRecord(
  id: number,
  payload: TaskPayload,
  actorId: number,
) {
  try {
    const [updated] = await db
      .update(tasks)
      .set({
        projectId: payload.projectId,
        assigneeId: payload.assigneeId ?? null,
        title: payload.title,
        description: payload.description ?? '',
        status: payload.status,
        priority: payload.priority,
        estimateHours: payload.estimateHours,
        dueDate: payload.dueDate,
        updatedAt: new Date(),
      })
      .where(eq(tasks.id, id))
      .returning();

    if (!updated) return null;

    await db.insert(activityLogs).values({
      actorId,
      entityType: 'task',
      entityId: updated.id,
      action: 'update',
      summary: `Обновлена задача «${updated.title}» (статус: ${updated.status})`,
    });

    return updated;
  } catch (error) {
    console.error('Failed to update task:', error);
    throw new Error('Не удалось обновить задачу.', { cause: error });
  }
}

export async function deleteTaskRecord(id: number, actorId: number) {
  try {
    const [deleted] = await db.delete(tasks).where(eq(tasks.id, id)).returning();
    if (!deleted) return null;

    await db.insert(activityLogs).values({
      actorId,
      entityType: 'task',
      entityId: deleted.id,
      action: 'delete',
      summary: `Удалена задача «${deleted.title}»`,
    });

    return deleted;
  } catch (error) {
    console.error('Failed to delete task:', error);
    throw new Error('Не удалось удалить задачу.', { cause: error });
  }
}

export async function listTeamUsers() {
  try {
    return await db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        department: users.department,
        createdAt: users.createdAt,
        assignedTasksCount: sql<number>`(select count(*)::int from tasks t where t.assignee_id = ${users.id})`,
        ledProjectsCount: sql<number>`(select count(*)::int from projects p where p.lead_id = ${users.id})`,
      })
      .from(users)
      .orderBy(asc(users.role), asc(users.fullName));
  } catch (error) {
    console.error('Failed to list team users:', error);
    throw new Error('Не удалось загрузить список участников.', { cause: error });
  }
}

export async function updateUserRoleAndDepartment(
  targetUserId: number,
  role: UserRole,
  department: string | undefined,
  actorId: number,
) {
  try {
    const targetRows = await db
      .select()
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);
    const target = targetRows[0];
    if (!target) return { status: 'not_found' as const };

    if (target.role === 'admin' && role === 'member') {
      const adminCountRows = await db
        .select({ total: count() })
        .from(users)
        .where(eq(users.role, 'admin'));
      if (Number(adminCountRows[0]?.total ?? 0) <= 1) {
        return { status: 'last_admin' as const };
      }
    }

    const [updated] = await db
      .update(users)
      .set({
        role,
        department: department ?? target.department,
        updatedAt: new Date(),
      })
      .where(eq(users.id, targetUserId))
      .returning();

    await db.insert(activityLogs).values({
      actorId,
      entityType: 'user',
      entityId: updated.id,
      action: 'role_change',
      summary: `Роль пользователя ${updated.fullName} изменена на «${role}»`,
    });

    return { status: 'ok' as const, user: updated };
  } catch (error) {
    console.error('Failed to update user role:', error);
    throw new Error('Не удалось обновить роль пользователя.', { cause: error });
  }
}

export async function listAuditLogs(params: {
  page: number;
  pageSize: number;
  entityType?: string;
}) {
  try {
    const whereClause =
      params.entityType && params.entityType !== 'all'
        ? eq(activityLogs.entityType, params.entityType)
        : undefined;

    const [totalRow, rows] = await Promise.all([
      db.select({ total: count() }).from(activityLogs).where(whereClause),
      db
        .select({
          id: activityLogs.id,
          entityType: activityLogs.entityType,
          entityId: activityLogs.entityId,
          action: activityLogs.action,
          summary: activityLogs.summary,
          createdAt: activityLogs.createdAt,
          actorName: users.fullName,
          actorEmail: users.email,
        })
        .from(activityLogs)
        .leftJoin(users, eq(activityLogs.actorId, users.id))
        .where(whereClause)
        .orderBy(desc(activityLogs.createdAt), desc(activityLogs.id))
        .limit(params.pageSize)
        .offset((params.page - 1) * params.pageSize),
    ]);

    const total = Number(totalRow[0]?.total ?? 0);
    return {
      items: rows,
      total,
      page: params.page,
      pageSize: params.pageSize,
      totalPages: Math.max(1, Math.ceil(total / params.pageSize)),
    };
  } catch (error) {
    console.error('Failed to list audit logs:', error);
    throw new Error('Не удалось загрузить журнал аудита.', { cause: error });
  }
}

export async function getSchemaCounts() {
  try {
    const [u, c, p, t, a] = await Promise.all([
      db.select({ total: count() }).from(users),
      db.select({ total: count() }).from(clients),
      db.select({ total: count() }).from(projects),
      db.select({ total: count() }).from(tasks),
      db.select({ total: count() }).from(activityLogs),
    ]);

    return {
      users: Number(u[0]?.total ?? 0),
      clients: Number(c[0]?.total ?? 0),
      projects: Number(p[0]?.total ?? 0),
      tasks: Number(t[0]?.total ?? 0),
      activityLogs: Number(a[0]?.total ?? 0),
    };
  } catch (error) {
    console.error('Failed to fetch schema counts:', error);
    throw new Error('Не удалось получить статистику таблиц.', { cause: error });
  }
}

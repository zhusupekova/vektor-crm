import { eq } from 'drizzle-orm';
import type { TaskPayload } from '../shared/validation.ts';
import { db } from './index.ts';
import { activityLogs, tasks, users } from './schema.ts';

export function createTaskRecord(payload: TaskPayload, actorId: number) {
  return db.transaction(async (tx) => {
    const [created] = await tx.insert(tasks).values({
      ...payload,
      assigneeId: payload.assigneeId ?? actorId,
      createdById: actorId,
    }).returning();
    await tx.insert(activityLogs).values({
      actorId, entityType: 'task', entityId: created.id, action: 'create',
      summary: `Создана задача «${created.title}»`,
    });
    return created;
  });
}

type Change = { action: 'update'; payload: TaskPayload } | { action: 'delete' };

export function changeTask(id: number, actorId: number, change: Change) {
  return db.transaction(async (tx) => {
    // Keep both permissions and assignment stable until the audit entry commits.
    const [actor] = await tx.select({ role: users.role }).from(users)
      .where(eq(users.id, actorId)).for('share');
    const [task] = await tx.select().from(tasks).where(eq(tasks.id, id)).for('update');
    if (!task) return { status: 404 } as const;
    const assignedEditor = change.action === 'update' && task.assigneeId === actorId;
    if (!actor || (actor.role !== 'admin' && task.createdById !== actorId && !assignedEditor)) {
      return { status: 403 } as const;
    }

    const [item] = change.action === 'delete'
      ? await tx.delete(tasks).where(eq(tasks.id, id)).returning()
      : await tx.update(tasks).set({
          ...change.payload,
          assigneeId: change.payload.assigneeId ?? null,
          updatedAt: new Date(),
        }).where(eq(tasks.id, id)).returning();

    await tx.insert(activityLogs).values({
      actorId, entityType: 'task', entityId: id, action: change.action,
      summary: change.action === 'delete'
        ? `Удалена задача «${item.title}»`
        : `Обновлена задача «${item.title}» (статус: ${item.status})`,
    });
    return { status: 200, item } as const;
  });
}

import type { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateDbUser, type DbUser } from '../db/queries.ts';

import { randomUUID } from 'node:crypto';
export const localDemo = process.env.LOCAL_SANDBOX === 'true' &&
  process.env.SQL_DB_NAME === 'vektor_demo' && process.env.SQL_HOST === 'postgres';
type Identity = { uid: string; email?: string; name?: string };
const demoSessions = new Map<string, Identity>();

export function openDemoSession(role: 'admin' | 'member') {
  if (!localDemo) throw new Error('Sandbox disabled');
  const token = randomUUID();
  if (demoSessions.size >= 32) demoSessions.delete([...demoSessions.keys()][0]);
  demoSessions.set(token, {
    uid: 'sandbox-' + role, email: role + '@example.org',
    name: role === 'admin' ? 'Алия · Администратор' : 'Данияр · Участник',
  });
  return token;
}

export interface AuthRequest extends Request {
  user?: Identity;
  dbUser?: DbUser;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Требуется авторизация (отсутствует токен)' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Требуется авторизация (пустой токен)' });
    return;
  }

  try {
    const decoded = localDemo ? demoSessions.get(token) : await adminAuth.verifyIdToken(token);
    if (!decoded) {
      res.status(401).json({ error: 'Сессия завершена' });
      return;
    }
    req.user = decoded;
    req.dbUser = await getOrCreateDbUser({
      uid: decoded.uid,
      email: decoded.email ?? `${decoded.uid}@user.local`,
      fullName: decoded.name || decoded.email?.split('@')[0] || 'Пользователь',
    });
    next();
    return;
  } catch (error) {
    console.error('Authentication or user sync failed:', error);
    res.status(401).json({ error: 'Сессия недействительна или истекла. Выполните вход повторно.' });
    return;
  }
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.dbUser) {
    res.status(401).json({ error: 'Требуется авторизация' });
    return;
  }
  if (req.dbUser.role !== 'admin') {
    res.status(403).json({
      error: 'Недостаточно прав: действие доступно только администраторам (RBAC)',
    });
    return;
  }
  next();
};

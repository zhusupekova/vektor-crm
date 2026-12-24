import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateDbUser, type DbUser } from '../db/queries.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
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
    const decoded = await adminAuth.verifyIdToken(token);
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

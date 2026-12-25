import { api } from './client';

export type Role = 'STAFF' | 'INSPECTOR';
// Phase 8 sessions predate roles and can only belong to housekeeping staff.
export type Staff = { staffId: string; username: string; role?: Role };
export type Session = { token: string; expiresAt: string; staff: Staff };

export function isSession(value: unknown): value is Session {
  const session = value as Partial<Session> | null;
  return typeof session?.token === 'string' && session.token.length > 0
    && typeof session.expiresAt === 'string' && Number.isFinite(Date.parse(session.expiresAt))
    && typeof session.staff?.staffId === 'string' && session.staff.staffId.length > 0
    && (session.staff.role === undefined || session.staff.role === 'STAFF' || session.staff.role === 'INSPECTOR')
    && typeof session.staff.username === 'string' && session.staff.username.length > 0;
}

export async function login(username: string, password: string) {
  const { data } = await api.post<unknown>('/auth/login', { username, password });
  if (!isSession(data) || Date.parse(data.expiresAt) <= Date.now()) {
    throw new Error('Invalid session response');
  }
  return data;
}

// Bind each request to its original session. Never set shared Axios defaults.
export function authorization(session: Session) {
  return { headers: { Authorization: `Bearer ${session.token}` } };
}

export async function fetchIdentity(session: Session) {
  const { data } = await api.get<Staff>('/me', authorization(session));
  return data?.staffId === session.staff.staffId && data.username === session.staff.username
    && (data.role ?? 'STAFF') === (session.staff.role ?? 'STAFF');
}

export async function revoke(session: Session) {
  await api.post('/auth/logout', null, authorization(session));
}

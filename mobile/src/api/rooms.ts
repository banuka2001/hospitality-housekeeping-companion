import { authorization, type Session } from './auth';
import { api } from './client';

export const statuses = ['PENDING', 'CLEANING', 'READY', 'INSPECTED'] as const;
export const priorities = ['HIGH', 'NORMAL'] as const;

export type Room = {
  id: string;
  number: string;
  priority: typeof priorities[number];
  status: typeof statuses[number];
  updatedAt: string;
  version: number;
};

export function isRoom(value: unknown): value is Room {
  const room = value as Room | null;
  return typeof room?.id === 'string' && /^[\w-]+$/.test(room.id)
    && typeof room.number === 'string' && !!room.number
    && priorities.includes(room.priority) && statuses.includes(room.status)
    && typeof room.updatedAt === 'string' && Number.isFinite(Date.parse(room.updatedAt))
    && Number.isSafeInteger(room.version) && room.version >= 0;
}

export async function fetchRooms(session: Session, id?: string): Promise<Room[]> {
  const path = id === undefined ? '/me/rooms' : '/rooms/' + encodeURIComponent(id);
  const { data } = await api.get<unknown>(path, authorization(session));
  const rooms = id === undefined ? data : [data];
  if (!Array.isArray(rooms) || !rooms.every(isRoom)
      || (id !== undefined && rooms[0].id !== id)
      || new Set(rooms.map(room => room.id)).size !== rooms.length) {
    throw new Error('Invalid room response');
  }
  return rooms;
}

export type StatusAction = {
  actionId: string;
  expectedVersion: number;
  status: 'CLEANING' | 'READY' | 'INSPECTED';
};

export async function changeStatus(session: Session, id: string, action: StatusAction) {
  const { data } = await api.patch<unknown>('/rooms/' + encodeURIComponent(id) + '/status',
    action, authorization(session));
  if (!isRoom(data) || data.id !== id || data.status !== action.status
      || data.version !== action.expectedVersion + 1) {
    throw new Error('Unconfirmed status response');
  }
  return data;
}

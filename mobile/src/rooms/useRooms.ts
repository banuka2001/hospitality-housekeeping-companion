import { randomUUID } from 'expo-crypto';
import axios from 'axios';
import { usePathname } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { changeStatus, fetchRooms, type Room, type StatusAction } from '../api/rooms';
import { useSession } from '../auth/SessionProvider';
import { clearRooms, forgetRoom, readRooms, saveRooms } from './cache';

export function useRooms(id?: string) {
  const path = usePathname();
  const { session, isCurrent, expire } = useSession();
  const [data, setData] = useState<Room[]>();
  const [cached, setCached] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const sequence = useRef(0);

  const pending = useRef<StatusAction | null>(null);
  const sending = useRef(false);
  const [saving, setSaving] = useState(false);
  const [review, setReview] = useState(false);

  async function advance() {
    const room = data?.[0];
    if (!session || !id || !room || sending.current || loading || cached || review) return;
    if (room.status !== 'PENDING' && room.status !== 'CLEANING') return;
    const action = pending.current ?? {
      actionId: randomUUID(), expectedVersion: room.version,
      status: room.status === 'PENDING' ? 'CLEANING' : 'READY',
    };
    pending.current = action;
    const request = ++sequence.current;
    const valid = () => isCurrent(session) && request === sequence.current;
    sending.current = true;
    setSaving(true);
    setMessage('');
    try {
      const result = await changeStatus(session, id, action);
      if (!valid()) return;
      pending.current = null;
      setData([result]);
      try {
        saveRooms(session.staff.staffId, [result], true);
      } catch {
        setMessage('Confirmed online. Could not save offline.');
      }
    } catch (error) {
      if (!valid()) return;
      const code = axios.isAxiosError(error) ? error.response?.status : undefined;
      if (code === 401) return expire(session);
      if (code === 403 || code === 404) {
        setData(undefined);
        try {
          forgetRoom(session.staff.staffId, id);
        } catch {
          setMessage('Room unavailable. Log out to remove saved rooms.');
          return;
        }
        setMessage('Room unavailable. Check your assignments.');
      } else if (code && code < 500 && code !== 408 && code !== 429) {
        setReview(true);
        setMessage(code === 409 ? 'Room changed. Refresh and review before continuing.'
          : 'Change rejected. Refresh the room to check permitted actions.');
      } else {
        setMessage('Change unconfirmed. Retry the same action or refresh.');
      }
    } finally {
      sending.current = false;
      if (valid()) setSaving(false);
    }
  }

  const refresh = useCallback(async () => {
    if (!session || sending.current) return;
    const request = ++sequence.current;
    const valid = () => isCurrent(session) && request === sequence.current;
    setCached(false);
    setLoading(true);
    setData(undefined);
    setMessage('');
    try {
      const rooms = await fetchRooms(session, id);
      if (!valid()) return;
      if (pending.current && rooms[0]?.version !== pending.current.expectedVersion) pending.current = null;
      setReview(false);
      setData(rooms);
      try {
        saveRooms(session.staff.staffId, rooms, id !== undefined);
      } catch {
        setMessage('Showing live rooms. Could not save them for offline use.');
      }
    } catch (error) {
      if (!valid()) return;
      const code = axios.isAxiosError(error) ? error.response?.status : undefined;
      if (code === 401) return expire(session);
      const unavailable = axios.isAxiosError(error) && (!code || code >= 500);
      if (unavailable) {
        try {
          const saved = readRooms(session.staff.staffId, id);
          if (!saved) {
            setMessage(id
              ? 'No saved details for this room. Reconnect to refresh.'
              : 'No saved rooms yet. Reconnect to load your assignments.');
            return;
          }
          setCached(true);
          setData(saved.rooms);
          setMessage('Service unavailable · Cached data from ' + new Date(saved.fetchedAt).toLocaleString()
            + '. Reconnect and refresh for current assignments.');
        } catch {
          setMessage('Cannot read saved rooms. Check storage and reconnect to refresh.');
        }
        return;
      }
      if (code === 403 || code === 404) {
        try {
          if (id === undefined) clearRooms();
          else forgetRoom(session.staff.staffId, id);
        } catch {
          setMessage('Room unavailable. Could not remove saved data. Log out and retry.');
          return;
        }
      }
      setMessage(code === 403 || code === 404
        ? 'Room unavailable. Check your assignments.'
        : 'Could not load assignments. Check your connection and try again.');
    } finally {
      if (valid()) setLoading(false);
    }
  }, [session, isCurrent, expire, id]);

  useEffect(() => {
    if (id === undefined && path !== '/rooms') return;
    void refresh();
    return () => { sequence.current++; };
  }, [refresh, path, id]);
  return { data, message, loading, cached, refresh, advance, saving, review, retry: !!pending.current };
}

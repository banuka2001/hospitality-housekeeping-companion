import { usePathname } from 'expo-router';
import axios from 'axios';
import { useCallback, useEffect, useRef, useState } from 'react';

import { fetchRooms, type Room } from '../api/rooms';
import { useSession } from '../auth/SessionProvider';

import { forgetRoom, saveRooms } from './cache';

export function useRooms(id?: string) {
  const path = usePathname();
  const { session, isCurrent, expire } = useSession();
  const [data, setData] = useState<Room[]>();
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const sequence = useRef(0);

  const refresh = useCallback(async () => {
    if (!session) return;
    const request = ++sequence.current;
    const valid = () => isCurrent(session) && request === sequence.current;
    setLoading(true);
    setMessage('');
    try {
      const rooms = await fetchRooms(session, id);
      if (!valid()) return;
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
      setData(undefined);
      if (id && (code === 403 || code === 404)) {
        try {
          forgetRoom(session.staff.staffId, id);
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
  return { data, message, loading, refresh };
}

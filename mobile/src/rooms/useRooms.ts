import { enqueue } from '../sync/queue';
import { project } from '../sync/projection';
import { useSync } from '../sync/SyncProvider';
import axios from 'axios';
import { usePathname } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { fetchRooms, type Room } from '../api/rooms';
import { useSession } from '../auth/SessionProvider';
import { clearRooms, forgetRoom, readRooms, saveRooms } from './cache';

export function useRooms(id?: string) {
  const path = usePathname();
  const { session, isCurrent, expire } = useSession();
  const [snapshots, setData] = useState<Room[]>();
  const [cached, setCached] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const sequence = useRef(0);

  const sync = useSync();
  const data = snapshots?.filter(room => !sync.items.some(item =>
    item.roomId === room.id && item.state === 'denied'
  )).map(room => {
    const latest = sync.confirmed[room.id];
    return latest?.version > room.version ? latest : room;
  });
  const denied = id && snapshots?.length && !data?.length;
  const plan = data?.[0] && project(data[0], sync.items, session?.staff.role);

  function advance() {
    const room = data?.[0];
    if (!session || !isCurrent(session) || !id || !room || loading || !plan?.next) return;
    try {
      enqueue(session.staff.staffId, room, { type: 'status', status: plan.next }, undefined, session.staff.role);
      sync.sync();
    } catch {
      setMessage('Could not save this change. Check saved work and try again.');
    }
  }

  const refresh = useCallback(async () => {
    if (!session) return;
    const request = ++sequence.current;
    const valid = () => isCurrent(session) && request === sequence.current;
    setCached(false);
    setLoading(true);
    setData(undefined);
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
  return { data, message: denied ? 'Room unavailable. Review saved work in Sync.' : sync.error || message, loading, cached, refresh, advance, plan };
}

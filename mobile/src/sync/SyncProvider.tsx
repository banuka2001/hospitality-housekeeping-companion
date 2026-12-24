import NetInfo from '@react-native-community/netinfo';
import type { Room } from '../api/rooms';
import { createWorker } from './worker';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';

import { useSession } from '../auth/SessionProvider';
import { cleanOrphans, list, receipts, type Receipt, type Item } from './queue';

function useDelivery() {
  const { session, isCurrent, expire } = useSession();
  const [loaded, setLoaded] = useState(false);
  const [offline, setOffline] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [reports, setReports] = useState<Receipt[]>([]);
  const [error, setError] = useState('');
  const reload = useCallback(() => {
    if (!session || !isCurrent(session)) return;
    try {
      setItems(list(session.staff.staffId));
      setReports(receipts(session.staff.staffId));
      setLoaded(true);
      setError('');
    } catch {
      setError('Cannot read saved changes. Check device storage and retry.');
    }
  }, [session, isCurrent]);
  const [confirmed, setConfirmed] = useState<Record<string, Room>>({});
  const worker = useMemo(() => session && createWorker(session, () => isCurrent(session),
    () => expire(session), room => {
      if (room) setConfirmed(previous => ({ ...previous, [room.id]: room }));
      reload();
    }, () => setError('Could not update saved work. Check storage and retry.')),
  [session, isCurrent, expire, reload]);

  const sync = useCallback(() => {
    reload();
    void worker?.run();
  }, [worker, reload]);

  useEffect(() => {
    if (!worker || !session) return;
    try {
      cleanOrphans(session.staff.staffId);
    } catch {
      // A failed cleanup must not prevent delivery.
    }
    sync();
    let connected: boolean | null = null;
    const unsubscribe = NetInfo.addEventListener(state => {
      setOffline(state.isConnected === false);
      if (state.isConnected && connected === false) sync();
      connected = state.isConnected;
    });
    return () => {
      unsubscribe();
      worker.cancelRetry();
    };
  }, [worker, sync, session]);
  return { loaded, offline, items, reports, error, sync, confirmed };
}

const Sync = createContext<ReturnType<typeof useDelivery> | null>(null);

export function SyncProvider({ children }: PropsWithChildren) {
  return <Sync.Provider value={useDelivery()}>{children}</Sync.Provider>;
}

export function useSync() {
  const value = useContext(Sync);
  if (!value) throw new Error('SyncProvider is missing');
  return value;
}

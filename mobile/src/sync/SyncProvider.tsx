import { createContext, useCallback, useContext, useEffect, useState, type PropsWithChildren } from 'react';

import { useSession } from '../auth/SessionProvider';
import { list, type Item } from './queue';

function useDelivery() {
  const { session, isCurrent } = useSession();
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState('');
  const reload = useCallback(() => {
    if (!session || !isCurrent(session)) return;
    try {
      setItems(list(session.staff.staffId));
      setError('');
    } catch {
      setError('Cannot read saved changes. Check device storage and retry.');
    }
  }, [session, isCurrent]);
  useEffect(reload, [reload]);
  return { items, error, reload };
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

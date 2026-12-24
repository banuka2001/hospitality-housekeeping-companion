import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import { createContext, type PropsWithChildren, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { fetchIdentity, isSession, login, revoke, type Session, type Staff } from '../api/auth';
import { clearRooms } from '../rooms/cache';
import { api } from '../api/client';

const key = 'housekeeping.session.v1';
const expired = 'Your session expired. Sign in again. Saved changes stay with your account.';

type Status = 'restoring' | 'clearing' | 'signedOut' | 'verified' | 'unverified' | 'storageError';
type Auth = {
  status: Status;
  staff: Staff | null;
  session: Session | null;
  isCurrent: (session: Session) => boolean;
  expire: (session: Session) => void;
  notice: string;
  signIn: (username: string, password: string) => Promise<string | null>;
  signOut: () => void;
  recheck: () => Promise<void>;
  retryStorage: () => void;
};

const SessionContext = createContext<Auth | null>(null);

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('SessionProvider is missing');
  return value;
}

export function SessionProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<Status>('restoring');
  const [notice, setNotice] = useState('');
  const current = useRef<Session | null>(null);
  const signingIn = useRef(false);

  const clearSession = useCallback(async (message: string) => {
    current.current = null;
    setNotice(message);
    setStatus('clearing');
    try {
      await SecureStore.deleteItemAsync(key);
      clearRooms();
      setStatus('signedOut');
    } catch {
      setStatus('storageError');
    }
  }, []);

  function signOut() {
    const session = current.current;
    if (!session) return;
    void clearSession('');
    // Remote revocation is best effort. Local logout must also work offline.
    void revoke(session).catch(() => undefined);
  }

  const recheck = useCallback(async () => {
    const session = current.current;
    if (!session) return;
    if (Date.parse(session.expiresAt) <= Date.now()) return clearSession(expired);
    try {
      const valid = await fetchIdentity(session);
      if (current.current !== session) return;
      if (!valid) return clearSession(expired);
      setStatus('verified');
    } catch (error) {
      if (current.current !== session) return;
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        return clearSession(expired);
      }
      setStatus('unverified');
    }
  }, [clearSession]);

  useEffect(() => {
    let mounted = true;
    async function restore() {
      try {
        const raw = await SecureStore.getItemAsync(key);
        if (!mounted) return;
        if (!raw) return setStatus('signedOut');
        const saved = JSON.parse(raw);
        if (!isSession(saved?.session) || saved.origin !== api.defaults.baseURL) {
          return clearSession(expired);
        }
        current.current = saved.session;
        await recheck();
      } catch {
        if (mounted) setStatus('storageError');
      }
    }
    void restore();
    return () => {
      mounted = false;
      current.current = null;
    };
  }, [clearSession, recheck]);

  const isCurrent = useCallback((session: Session) => current.current === session, []);
  const expire = useCallback((session: Session) => {
    if (isCurrent(session)) void clearSession(expired);
  }, [clearSession, isCurrent]);

  const active = status === 'verified' || status === 'unverified';
  useEffect(() => {
    const session = current.current;
    if (!active || !session) return;
    const timer = setTimeout(() => {
      if (current.current === session) void clearSession(expired);
    }, Math.max(0, Date.parse(session.expiresAt) - Date.now()));
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void recheck();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [active, clearSession, recheck]);

  async function signIn(username: string, password: string) {
    if (signingIn.current || status !== 'signedOut') return null;
    signingIn.current = true;
    setNotice('');
    try {
      const session = await login(username, password);
      try {
        await SecureStore.setItemAsync(key, JSON.stringify({ origin: api.defaults.baseURL, session }));
      } catch {
        void revoke(session).catch(() => undefined);
        return 'Could not save your session securely. Please try again.';
      }
      current.current = session;
      setStatus('verified');
      return null;
    } catch (error) {
      if (axios.isAxiosError(error) && [400, 401].includes(error.response?.status ?? 0)) {
        return 'Username or password is incorrect.';
      }
      return "Couldn't reach the service. Check your connection and try again.";
    } finally {
      signingIn.current = false;
    }
  }

  return (
    <SessionContext.Provider value={{
      session: active ? current.current : null, isCurrent, expire,
      status, notice, staff: active ? current.current?.staff ?? null : null,
      signIn, signOut, recheck, retryStorage: () => void clearSession('Please sign in again.'),
    }}>
      {children}
    </SessionContext.Provider>
  );
}

import { forgetRoom } from '../rooms/cache';
import { cleanup, MissingPhoto } from '../issues/files';
import { sendReport } from '../api/issues';
import axios from 'axios';
import type { Session } from '../api/auth';
import { changeStatus, type Room } from '../api/rooms';
import { blocked } from './projection';
import { complete, list, mark, type Item } from './queue';

async function deliver(session: Session, item: Item) {
  if (item.payload.type === 'issue') {
    return sendReport(session, item.roomId, item.actionId, item.expectedVersion, item.payload);
  }
  return changeStatus(session, item.roomId, {
    actionId: item.actionId, expectedVersion: item.expectedVersion, status: item.payload.status,
  });
}

export function createWorker(session: Session, current: () => boolean, expire: () => void,
  publish: (room?: Room) => void, storageError: () => void) {
  let busy = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function cancelRetry() {
    clearTimeout(timer);
  }

  async function run() {
    if (busy || !current()) return;
    cancelRetry();
    busy = true;
    try {
      while (current()) {
        const [item] = list(session.staff.staffId);
        if (!item || blocked(item) || item.staffId !== session.staff.staffId) return;
        mark(item, 'sending');
        publish();
        let result: Room | { reference: string };
        try {
          result = await deliver(session, item);
        } catch (error) {
          if (!current()) return;
          const code = axios.isAxiosError(error) ? error.response?.status : undefined;
          if (code === 401) return expire();
          if (code === 403 || code === 404) {
            mark(item, 'denied', 'Room unavailable. Check your assignments.');
            forgetRoom(item.staffId, item.roomId);
          } else if (error instanceof MissingPhoto) {
            mark(item, 'failed', 'Attachment unavailable. Review and discard before making a new report.');
          } else if (code === 409) mark(item, 'conflict', 'Room changed. Review required.');
          else if (code && code < 500 && code !== 408 && code !== 429) {
            mark(item, 'failed', 'Change rejected. Review required.');
          } else {
            mark(item, 'retry', 'Change unconfirmed. Waiting to retry.');
            timer = setTimeout(run, Math.min(30000, 2000 * 2 ** Math.min(4, item.attempts)));
          }
          publish();
          return;
        }
        if (!current()) return;
        complete(item, result);
        cleanup([item]);
        publish('reference' in result ? undefined : result);
      }
    } catch {
      if (current()) storageError();
    } finally {
      busy = false;
    }
  }
  return { run, cancelRetry };
}

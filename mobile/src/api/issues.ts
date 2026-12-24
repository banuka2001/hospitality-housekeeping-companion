import { upload, type Attachment } from '../issues/files';
import { authorization, type Session } from './auth';
import { api } from './client';

export const categories = ['MAINTENANCE', 'ELECTRICAL', 'PLUMBING', 'MISSING_SUPPLIES', 'OTHER'] as const;
export type Category = typeof categories[number];
export type Report = { type: 'issue'; category: Category; notes: string; photo?: Attachment };

export async function sendReport(session: Session, roomId: string, actionId: string,
  expectedVersion: number, report: Report) {
  const body = new FormData();
  body.append('roomId', roomId);
  body.append('actionId', actionId);
  body.append('expectedVersion', String(expectedVersion));
  body.append('category', report.category);
  body.append('notes', report.notes);
  if (report.photo) body.append('photo', upload(session.staff.staffId, actionId, report.photo) as unknown as Blob);
  const { data } = await api.post('/issues', body, {
    headers: { ...authorization(session).headers, 'Content-Type': 'multipart/form-data' },
    timeout: 20000,
  });
  if (typeof data?.reference !== 'string' || !/^ISS-[\da-f-]{36}$/i.test(data.reference)) {
    throw new Error('Missing receipt');
  }
  return { reference: data.reference as string };
}

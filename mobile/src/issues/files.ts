import { Directory, File, Paths } from 'expo-file-system';
import type { Photo } from './PhotoField';
import type { Item } from '../sync/queue';

export type Attachment = Photo & { checksum: string };
export class MissingPhoto extends Error {}

function target(staffId: string, actionId: string) {
  return new File(Paths.document, 'reports', encodeURIComponent(staffId), actionId);
}

export function removePhoto(staffId: string, actionId: string) {
  try {
    const file = target(staffId, actionId);
    if (file.exists) file.delete();
  } catch {
    // Retry orphan cleanup at next login.
  }
}

export function copyPhoto(staffId: string, actionId: string, photo: Photo): Attachment {
  const file = target(staffId, actionId);
  if (file.exists) throw new Error('File already exists');
  file.parentDirectory.create({ intermediates: true, idempotent: true });
  try {
    new File(photo.uri).copySync(file);
    const checksum = file.md5;
    if (!checksum || file.size !== photo.size) throw new MissingPhoto();
    return { ...photo, uri: file.uri, checksum };
  } catch (error) {
    removePhoto(staffId, actionId);
    throw error;
  }
}

export function upload(staffId: string, actionId: string, photo: Attachment) {
  try {
    const file = target(staffId, actionId);
    if (file.uri === photo.uri && file.exists && file.size === photo.size && file.md5 === photo.checksum) {
      return { uri: file.uri, type: photo.mime, name: photo.mime === 'image/png' ? 'sample.png' : 'sample.jpg' };
    }
  } catch {
    // Treat storage failures as missing attachments, never send a different payload.
  }
  throw new MissingPhoto();
}

export function cleanup(items: Item[]) {
  for (const item of items) {
    if (item.payload.type === 'issue' && item.payload.photo) removePhoto(item.staffId, item.actionId);
  }
}

export function sweep(staffId: string, retained: string[]) {
  const dir = new Directory(Paths.document, 'reports', encodeURIComponent(staffId));
  if (dir.exists) for (const entry of dir.list()) {
    if (entry instanceof File && !retained.includes(entry.name)) entry.delete();
  }
}

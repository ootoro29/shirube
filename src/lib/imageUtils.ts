import type { ImageAttachment } from '@/types/shirube';
import { makeId } from './tree';

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('画像の読み込みに失敗しました。'));
    reader.readAsDataURL(file);
  });
}

export async function createImageAttachmentFromFile(
  file: File
): Promise<ImageAttachment> {
  const src = await readFileAsDataUrl(file);
  const cleanName = file.name?.trim() || 'image.png';
  const defaultCaption = cleanName.replace(/\.[^.]+$/, '');
  return {
    id: makeId('img'),
    name: cleanName,
    caption: defaultCaption,
    src,
  };
}

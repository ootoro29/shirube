'use client';

import React from 'react';
import { Trash2 } from 'lucide-react';
import type { ImageAttachment } from '@/types/shirube';

interface ImageGalleryProps {
  images: ImageAttachment[];
  editable?: boolean;
  onUpdateCaption?: (id: string, caption: string) => void;
  onDelete?: (id: string) => void;
  className?: string;
}

export default function ImageGallery({
  images,
  editable = false,
  onUpdateCaption,
  onDelete,
  className = '',
}: ImageGalleryProps) {
  if (!images || images.length === 0) return null;

  return (
    <div className={`space-y-3 ${className}`}>
      {images.map((img) => (
        <figure
          key={img.id}
          className="group/img relative border border-[#E6E2D8] bg-[#FAF9F6] p-2.5"
        >
          <div className="flex justify-center overflow-x-auto">
            <img
              src={img.src}
              alt={img.caption || img.name}
              className="max-h-[420px] max-w-full object-contain"
            />
          </div>

          <figcaption className="mt-2 flex items-center justify-between gap-2">
            {editable && onUpdateCaption ? (
              <input
                type="text"
                value={img.caption}
                onChange={(e) => onUpdateCaption(img.id, e.target.value)}
                placeholder="図のキャプション（任意）"
                className="min-w-0 flex-1 bg-transparent text-[11px] text-[#5C5850] placeholder:text-[#A6A198] focus:border-b focus:border-[#2B4C7E] focus:outline-none"
              />
            ) : img.caption ? (
              <span className="text-[11px] text-[#6E6A63]">{img.caption}</span>
            ) : (
              <span />
            )}

            {editable && onDelete && (
              <button
                type="button"
                onClick={() => onDelete(img.id)}
                title="画像を削除"
                className="p-1 text-[#9E9990] opacity-70 transition group-hover/img:opacity-100 hover:text-[#9B2C2C] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

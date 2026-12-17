import React, { useState } from 'react';
import { Film, Tv } from 'lucide-react';

interface MediaImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackType?: 'channel' | 'poster' | 'banner';
  title?: string;
}

export const MediaImage: React.FC<MediaImageProps> = ({
  src,
  alt,
  className = '',
  fallbackType = 'poster',
  title,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    const label = (title || alt || '?').trim();
    const initials = label
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');

    return (
      <div
        onContextMenu={(e) => e.preventDefault()}
        className={`flex flex-col items-center justify-center bg-[#151821] text-slate-400 select-none overflow-hidden ${className}`}
        role="img"
        aria-label={alt}
      >
        {fallbackType === 'channel' ? (
          <div className="flex flex-col items-center justify-center gap-1.5 p-2 text-center">
            <Tv className="w-6 h-6 text-slate-500" />
            <span className="text-xs font-semibold tracking-wide text-slate-300 line-clamp-1">
              {initials || 'TV'}
            </span>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 p-4 text-center">
            <Film className="w-7 h-7 text-slate-600" />
            <span className="text-xs font-medium text-slate-400 line-clamp-2 max-w-[14ch]">
              {label}
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      draggable={false}
      onContextMenu={(e) => e.preventDefault()}
      onError={() => setFailed(true)}
      className={`select-none ${className}`}
    />
  );
};

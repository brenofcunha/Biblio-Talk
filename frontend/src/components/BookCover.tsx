import { useEffect, useState } from 'react';

interface BookCoverProps {
  title: string;
  author: string;
  coverUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-12 h-[72px]',
  md: 'w-16 h-24',
  lg: 'w-24 h-36',
};

const PALETTES = [
  'bg-[#134235] text-[#F9FAF7] border-[#2D5A4C]',
  'bg-[#5A2F29] text-[#F9FAF7] border-[#75453F]',
  'bg-[#2C3E4C] text-[#F9FAF7] border-[#4A6173]',
  'bg-[#3C4D46] text-[#F9FAF7] border-[#51625B]',
];

function getPaletteIndex(title: string): number {
  let sum = 0;
  for (let i = 0; i < title.length; i += 1) {
    sum += title.charCodeAt(i);
  }
  return sum % PALETTES.length;
}

export function BookCover({
  title,
  author,
  coverUrl,
  size = 'md',
  className = '',
}: BookCoverProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [coverUrl]);

  const showFallback = !coverUrl || imgFailed;
  const paletteClass = PALETTES[getPaletteIndex(title)];

  if (!showFallback) {
    return (
      <img
        src={coverUrl}
        alt={`Capa de ${title}`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${SIZE_CLASSES[size]} object-cover rounded-sm shrink-0 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/50 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={`Capa tipográfica de ${title}`}
      className={`${SIZE_CLASSES[size]} ${paletteClass} rounded-sm shrink-0 border p-1.5 flex flex-col justify-between overflow-hidden select-none ${className}`}
    >
      <div className="border-t border-white/25 pt-1">
        <p
          className={`font-headline font-semibold leading-tight line-clamp-3 ${
            size === 'sm' ? 'text-[9px]' : size === 'md' ? 'text-[11px]' : 'text-sm'
          }`}
        >
          {title}
        </p>
      </div>
      <p
        className={`opacity-80 truncate border-b border-white/25 pb-0.5 ${
          size === 'sm' ? 'text-[7px]' : 'text-[9px]'
        }`}
      >
        {author}
      </p>
    </div>
  );
}

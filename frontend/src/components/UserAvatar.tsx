import { useEffect, useState } from 'react';
import { DEFAULT_ACCENT_COLOR, resolveAvatarSrc } from '../constants/profilePresets';

interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  accentColor?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[12px]',
  sm: 'w-9 h-9 text-[14px]',
  md: 'w-11 h-11 text-[17px]',
  lg: 'w-16 h-16 text-[24px]',
  xl: 'w-24 h-24 text-[34px]',
};

function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return 'L';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export function UserAvatar({
  name,
  avatarUrl,
  accentColor,
  size = 'md',
  className = '',
}: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedSrc = resolveAvatarSrc(avatarUrl);
  const ringColor = accentColor?.trim() || DEFAULT_ACCENT_COLOR;

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedSrc]);

  if (resolvedSrc && !imgFailed) {
    return (
      <img
        src={resolvedSrc}
        alt={`Avatar de ${name}`}
        onError={() => setImgFailed(true)}
        style={{ borderColor: ringColor }}
        className={`${SIZE_CLASSES[size]} rounded-full object-cover shrink-0 border-2 bg-light-surface-container dark:bg-dark-surface-container ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={`Iniciais de ${name}`}
      style={{ borderColor: ringColor, backgroundColor: ringColor }}
      className={`${SIZE_CLASSES[size]} rounded-full shrink-0 border-2 text-[#F8F7F4] font-headline font-semibold flex items-center justify-center select-none ${className}`}
    >
      {getInitials(name)}
    </div>
  );
}

import React, { useState } from 'react';
import clsx from 'clsx';

import { generateAvatarInitial } from '../utils';

const AVATAR_BG_CLASSES = [
  'bg-[#006EFF]',
  'bg-[#3B82F6]',
  'bg-[#0D9488]',
  'bg-[#6366F1]',
  'bg-[#D97706]',
  'bg-[#E11D48]',
];

export function getAvatarBgClass(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_BG_CLASSES[Math.abs(hash) % AVATAR_BG_CLASSES.length];
}

export interface IUserAvatarProps {
  src?: string;
  name: string;
  seed?: string;
  className?: string;
  fallbackBgClassName?: string;
  imgClassName?: string;
}

const UserAvatar = ({
  src,
  name,
  seed,
  className,
  fallbackBgClassName,
  imgClassName,
}: IUserAvatarProps) => {
  const normalizedSrc = typeof src === 'string' ? src.trim() : '';
  const [failedSrc, setFailedSrc] = useState<string>('');
  const showImage = Boolean(normalizedSrc) && failedSrc !== normalizedSrc;
  const initials = generateAvatarInitial(name);
  const bgClass = fallbackBgClassName ?? getAvatarBgClass(seed || name);

  return (
    <div
      className={clsx(
        'flex items-center justify-center overflow-hidden select-none text-white font-medium shrink-0',
        !showImage && bgClass,
        className,
      )}
    >
      {showImage ? (
        <img
          src={normalizedSrc}
          alt={name}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setFailedSrc(normalizedSrc)}
          className={clsx('w-full h-full object-cover', imgClassName)}
        />
      ) : (
        initials
      )}
    </div>
  );
};

export default React.memo(UserAvatar);

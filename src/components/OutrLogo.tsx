import React from 'react';
import { useAuth } from '../contexts/AuthContext';

export const OFFICIAL_OUTR_LOGO_PATH = '/assets/aistudio/image_9590d62f.png';

interface OutrLogoProps {
  size?: 'sm' | 'md' | 'lg';
  onDark?: boolean;
  className?: string;
}

export const OutrLogo: React.FC<OutrLogoProps> = ({
  size = 'md',
  onDark = false,
  className = '',
}) => {
  const { metadata } = useAuth();
  const logoSrc = metadata?.customLogoUrl || OFFICIAL_OUTR_LOGO_PATH;

  const px = size === 'sm' ? 38 : size === 'lg' ? 72 : 46;

  return (
    <div
      style={{ width: px, height: px }}
      className={`shrink-0 flex items-center justify-center ${
        onDark ? 'bg-white rounded-full p-0.5 shadow-sm' : ''
      } ${className}`}
    >
      <img
        src={logoSrc}
        alt="Odisha University of Technology and Research, Bhubaneswar Logo"
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain"
      />
    </div>
  );
};

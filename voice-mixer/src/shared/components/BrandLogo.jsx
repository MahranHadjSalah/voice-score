import React from 'react';
import iconUrl from '../../../src-tauri/icons/128x128.png';

export default function BrandLogo({ size = 38, className = '', alt = 'Voice Mixer' }) {
  return (
    <div
      className={`brand-logo ${className}`}
      style={{ width: size, height: size }}
    >
      <img src={iconUrl} alt={alt} draggable={false} />
    </div>
  );
}

export { iconUrl };

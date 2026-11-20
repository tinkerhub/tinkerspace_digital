
import React from 'react';
import { USER_BADGES, BADGE_METADATA } from '../../utils/constants/badgeConfig';

function AchievementBadge({ type, alt }) {
  return (
    <img 
      src={`${process.env.PUBLIC_URL}/images/${type}.png`}
      alt={alt}
      style={{
        width: '100%',
        height: '100%',
        objectFit: 'contain',
      }}
    />
  );
}

export default function UserBadges({ name, scale = 1 }) {
  const userBadges = USER_BADGES[name] || [];
  const size = Math.max(16, 56 * scale);
  return (
    <div style={{
      position: 'absolute',
      top: `${170 * scale}px`,
      right: `${Math.max(1, 4 * scale)}px`,
      width: `${size}px`,
      height: `${size}px`,
      transform: 'translateY(-50%)',
      zIndex: 2,
      display: 'flex',
      flexDirection: 'column',
      gap: `${Math.max(1, 4 * scale)}px`
    }}>
      {[...userBadges]
        .filter((badge) => BADGE_METADATA[badge])
        .sort((a, b) => (BADGE_METADATA[a]?.priority ?? 99) - (BADGE_METADATA[b]?.priority ?? 99))
        .map((badgeType) => (
          <AchievementBadge 
            key={badgeType}
            type={badgeType}
            alt={BADGE_METADATA[badgeType]?.alt || badgeType}
          />
        ))}
    </div>
  );
}
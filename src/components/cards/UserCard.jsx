import React, { useState, useRef, useEffect } from 'react';
import { USER_BADGES } from '../../utils/constants/badgeConfig';
import UserImage from '../userdetails/UserImage';
import UserBadges from '../userdetails/UserBadges';
import UserInfo from '../userdetails/UserInfo';

// Color mapping for different user purposes with soft pastel colors
const PURPOSE_COLORS = {
  'Attending an event': '#FFD1D1', // Soft Red
  'On duty': '#FFE5B4', // Soft Orange
  'Visiting': '#D1FFD1', // Soft Green
  'Working on a project': '#D1E8FF', // Soft Blue
  'Self Learning': '#E8D1FF', // Soft Purple
  'default': '#FFF3B0' // Soft Yellow
};

const UserCard = ({ card, scale = 1 }) => {
  const [isOverflowing, setIsOverflowing] = useState(false);
  const textRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    if (textRef.current && containerRef.current) {
      const textWidth = textRef.current.scrollWidth;
      const containerWidth = containerRef.current.clientWidth;
      setIsOverflowing(textWidth - containerWidth > 1);
    }
  }, [card?.name]);

  if (!card) return null;

  const userBadges = (card.name && USER_BADGES[card.name]) || [];
  const hasSecurityBadge = userBadges.includes('guard');
  const displayPurpose = hasSecurityBadge ? 'On duty' : (card.purpose || 'default');
  const purposeColor = PURPOSE_COLORS[displayPurpose] || PURPOSE_COLORS['default'];

  return (
    <div 
      className="relative bg-white/80 dark:bg-zinc-900/80 backdrop-blur-sm rounded-lg border border-white/60 dark:border-white/10 shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.3)] overflow-hidden flex flex-col items-center transition-all duration-300"
      style={{ width: '100%', height: '100%' }}
    >
      <UserImage
        src={card.avatar}
        alt={card.name}
        purpose={displayPurpose}
        purposeColor={purposeColor}
        scale={scale}
      />
      <UserBadges name={card.name} scale={scale} />
      <UserInfo
        card={card}
        textRef={textRef}
        containerRef={containerRef}
        isOverflowing={isOverflowing}
        scale={scale}
      />
    </div>
  );
};

export default React.memo(UserCard);
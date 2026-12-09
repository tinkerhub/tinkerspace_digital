import React from 'react';

/**
 * A website shown as one view of the rotation. It stays mounted while hidden,
 * so the page loads once and not on every turn.
 */
const WebsiteSlide = ({ title, url, isActive }) => (
  <div
    // Keep z-[60] while hidden: dropping it on exit put the header, quote and
    // vector above the still-fading frame before the makers view appeared.
    className={`absolute inset-0 z-[60] transition-[opacity,transform] duration-1000 ease-in-out will-change-[opacity,transform] ${
      isActive ? 'opacity-100 scale-100' : 'opacity-0 scale-[1.03] pointer-events-none'
    }`}
  >
    <iframe
      src={url}
      title={title}
      sandbox="allow-scripts allow-same-origin"
      allow="autoplay; screen-wake-lock"
      className="h-full w-full border-0 bg-white"
    />
  </div>
);

export default WebsiteSlide;

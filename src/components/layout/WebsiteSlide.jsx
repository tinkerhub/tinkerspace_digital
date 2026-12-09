import React from 'react';

/**
 * A website shown as one view of the rotation. It stays mounted while hidden,
 * so the page loads once and not on every turn.
 */
const WebsiteSlide = ({ title, url, isActive }) => (
  <div
    className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
      isActive ? 'opacity-100 z-[60]' : 'opacity-0 z-0 pointer-events-none'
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

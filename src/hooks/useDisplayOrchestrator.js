import { useState, useEffect, useRef } from 'react';
import DISPLAY_CONFIG from '../utils/constants/displayConfig';
import { nextView } from '../utils/rotation';

const { VIEWS } = DISPLAY_CONFIG;

export const slideKey = (slide) => `link-${slide.id}`;

/**
 * useDisplayOrchestrator — content-aware display controller.
 *
 * Rotation order: Makers, Calendar, then each website link.
 *
 * Rules:
 *   • Nothing to show → Fallback, no rotation.
 *   • Only one view → stay on it, no rotation.
 *   • Otherwise step through the list. Makers and Calendar dwell for their
 *     resolved duration (screen override, else global) times their page count,
 *     so every page gets shown. Changing a duration or page count live
 *     immediately reschedules the in-flight timer.
 */
export default function useDisplayOrchestrator({
  makerCount = 0,
  makerPages = 1,
  calendarEventCount = 0,
  calendarPages = 1,
  slides = [],
  hasFetched = false,
  calendarEnabled = true,
  makersEnabled = true,
  makersDurationMs = DISPLAY_CONFIG.MAKER_DURATION,
  calendarDurationMs = DISPLAY_CONFIG.CALENDAR_DURATION,
}) {
  const views = [
    makersEnabled && makerCount > 0 && { key: VIEWS.MAKERS, duration: makersDurationMs * makerPages },
    calendarEnabled && calendarEventCount > 0 && { key: VIEWS.CALENDAR, duration: calendarDurationMs * calendarPages },
    ...slides.map((slide) => ({ key: slideKey(slide), duration: slide.duration_ms })),
  ].filter(Boolean);

  // Start with makers view by default so it doesn't flash calendar on load
  const [currentView, setCurrentView] = useState(VIEWS.MAKERS);

  const keys = views.map((view) => view.key);
  const keyList = keys.join();
  const keysRef = useRef(keys);
  keysRef.current = keys;
  const duration = views.find((view) => view.key === currentView)?.duration;

  useEffect(() => {
    // Still loading data, don't force a view yet
    if (!hasFetched) return;

    if (!keysRef.current.includes(currentView)) {
      setCurrentView(keysRef.current[0] ?? VIEWS.FALLBACK);
      return;
    }
    if (keysRef.current.length < 2) return;

    const timer = setTimeout(() => setCurrentView(nextView(keysRef.current, currentView)), duration);
    return () => clearTimeout(timer);
  }, [currentView, hasFetched, keyList, duration]);

  return { currentView };
}

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

/**
 * Enabled website links for this screen's space, kept live. A failed request
 * keeps the previous list: dropping a slide would unload its page.
 */
export default function useSlides(spaceId) {
  const [slides, setSlides] = useState([]);

  useEffect(() => {
    if (!supabase || !spaceId) return;
    let latest = 0;
    let cancelled = false;

    const load = async () => {
      const request = ++latest;
      const { data, error } = await supabase
        .from('slides')
        .select('*')
        .eq('enabled', true)
        .or(`space_id.is.null,space_id.eq.${spaceId}`)
        .order('id'); // fixed order: React must never move a loaded iframe
      if (error) console.error('slides query failed:', error);
      else if (!cancelled && request === latest) setSlides(data);
    };

    const channel = supabase
      .channel(`slides-${spaceId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'slides' }, load)
      // also catches up on changes missed while disconnected
      .subscribe((status) => status === 'SUBSCRIBED' && load());
    load();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [spaceId]);

  return slides;
}

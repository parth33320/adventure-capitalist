import { useEffect, useState } from 'react';

// Tracks a CSS media query. Without matchMedia (tests, old browsers) it returns the fallback.
export function useMedia(query, fallback = true) {
  const supported = typeof window !== 'undefined' && !!window.matchMedia;
  const [value, setValue] = useState(supported ? window.matchMedia(query).matches : fallback);
  useEffect(() => {
    if (!supported) return undefined;
    const mq = window.matchMedia(query);
    const on = () => setValue(mq.matches);
    on();
    if (mq.addEventListener) mq.addEventListener('change', on); else mq.addListener(on);
    return () => { if (mq.removeEventListener) mq.removeEventListener('change', on); else mq.removeListener(on); };
  }, [query, supported]);
  return value;
}

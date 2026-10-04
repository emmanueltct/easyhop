import { useRef, useEffect, useCallback, useState } from "react";

/**
 * Auto-slide hook: advances scroll by one card every `intervalMs`.
 * Only slides when content overflows. Pauses on hover/touch/drag/wheel,
 * resumes after `resumeDelay` ms of inactivity. Continues from the current position.
 */
export function useAutoSlide(itemCount: number, intervalMs = 1500, resumeDelay = 3000) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const pauseTimer = useRef<ReturnType<typeof setTimeout>>();

  const pauseAutoSlide = useCallback(() => {
    setPaused(true);
    if (pauseTimer.current) clearTimeout(pauseTimer.current);
    pauseTimer.current = setTimeout(() => setPaused(false), resumeDelay);
  }, [resumeDelay]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || itemCount === 0) return;
    const handlers = ["touchstart", "mousedown", "wheel", "mouseenter", "pointermove"] as const;
    handlers.forEach(evt => el.addEventListener(evt, pauseAutoSlide, { passive: true }));
    return () => {
      handlers.forEach(evt => el.removeEventListener(evt, pauseAutoSlide));
      if (pauseTimer.current) clearTimeout(pauseTimer.current);
    };
  }, [itemCount, pauseAutoSlide]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || itemCount <= 1 || paused) return;
    const timer = setInterval(() => {
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 4) return; // nothing to scroll
      const first = el.children[0] as HTMLElement | undefined;
      const step = first ? first.offsetWidth + 16 : 200;
      if (el.scrollLeft + step > maxScroll + 4) el.scrollTo({ left: 0, behavior: "smooth" });
      else el.scrollBy({ left: step, behavior: "smooth" });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [itemCount, paused, intervalMs]);

  return scrollRef;
}

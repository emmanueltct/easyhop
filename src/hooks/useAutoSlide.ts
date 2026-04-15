import { useRef, useEffect, useCallback, useState } from "react";

/**
 * Auto-slide hook: advances scroll position every `intervalMs` (default 1500ms).
 * Pauses on user touch/mouse interaction, resumes after `resumeDelay` ms of inactivity.
 */
export function useAutoSlide(itemCount: number, intervalMs = 1500, resumeDelay = 3000) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const pauseTimer = useRef<ReturnType<typeof setTimeout>>();
  const autoTimer = useRef<ReturnType<typeof setInterval>>();

  const pauseAutoSlide = useCallback(() => {
    setPaused(true);
    if (pauseTimer.current) clearTimeout(pauseTimer.current);
    pauseTimer.current = setTimeout(() => setPaused(false), resumeDelay);
  }, [resumeDelay]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || itemCount === 0) return;

    // Attach interaction listeners
    const handlers = ["touchstart", "mousedown", "wheel"] as const;
    handlers.forEach(evt => el.addEventListener(evt, pauseAutoSlide, { passive: true }));

    return () => {
      handlers.forEach(evt => el.removeEventListener(evt, pauseAutoSlide));
      if (pauseTimer.current) clearTimeout(pauseTimer.current);
    };
  }, [itemCount, pauseAutoSlide]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || itemCount === 0 || paused) {
      if (autoTimer.current) clearInterval(autoTimer.current);
      return;
    }

    // Calculate card width from first child
    const firstChild = el.children[0] as HTMLElement | undefined;
    const cardWidth = firstChild ? firstChild.offsetWidth + 16 : 200; // 16 = gap
    let currentIndex = 0;
    const maxScroll = el.scrollWidth - el.clientWidth;

    autoTimer.current = setInterval(() => {
      currentIndex++;
      const targetScroll = currentIndex * cardWidth;
      if (targetScroll >= maxScroll) {
        currentIndex = 0;
        el.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        el.scrollTo({ left: targetScroll, behavior: "smooth" });
      }
    }, intervalMs);

    return () => {
      if (autoTimer.current) clearInterval(autoTimer.current);
    };
  }, [itemCount, paused, intervalMs]);

  return scrollRef;
}

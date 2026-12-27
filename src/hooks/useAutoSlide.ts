import { useRef, useEffect, useCallback, useState } from "react";

/**
 * Auto-slide hook for a strip whose first `itemCount` cards are repeated once.
 * It cycles seamlessly by moving from the original cards into their copies,
 * then resetting by exactly one set width while the same cards are visible.
 * Only slides when content overflows. Pauses on hover/touch/drag/wheel, pauses
 * while the strip is off-screen, resumes after `resumeDelay` ms of inactivity.
 * Continues from the current position.
 */
export function useAutoSlide(itemCount: number, intervalMs = 1500, resumeDelay = 3000) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const pauseTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setIsVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => setIsVisible(entry.isIntersecting),
      { threshold: 0.01 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [itemCount]);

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
    if (!el || itemCount <= 1 || paused || !isVisible) return;
    const timer = setInterval(() => {
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 4) return; // nothing to scroll
      const children = Array.from(el.children).filter(
        (child): child is HTMLElement => child instanceof HTMLElement
      );
      if (children.length <= itemCount) return;

      const containerLeft = el.getBoundingClientRect().left;
      const cycleDistance = el.scrollLeft + children[itemCount].getBoundingClientRect().left - containerLeft;
      if (cycleDistance <= el.clientWidth + 4) return; // original set already fits

      if (el.scrollLeft >= cycleDistance - 4) {
        el.scrollLeft = Math.max(0, el.scrollLeft - cycleDistance);
        return;
      }

      const targets = children.map((child) => Math.min(
        maxScroll,
        Math.max(0, el.scrollLeft + child.getBoundingClientRect().left - containerLeft)
      ));
      const currentIndex = targets.slice(0, itemCount).reduce((closest, target, index) =>
        Math.abs(target - el.scrollLeft) < Math.abs(targets[closest] - el.scrollLeft) ? index : closest,
      0);
      el.scrollTo({ left: targets[currentIndex + 1], behavior: "smooth" });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [itemCount, paused, isVisible, intervalMs]);

  return scrollRef;
}

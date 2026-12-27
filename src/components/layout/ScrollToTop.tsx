import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/** Resets scroll position when navigating to a different page (hash links keep native scrolling). */
const ScrollToTop = () => {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [pathname, hash]);

  return null;
};

export default ScrollToTop;

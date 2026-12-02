import { useCallback, useSyncExternalStore } from "react";

/**
 * Whether a CSS media query currently matches, e.g. `useMediaQuery("(min-width: 1280px)")`.
 * Re-renders when the result changes (window resize, rotation, OS settings).
 */
const useMediaQuery = (query) => {
  const subscribe = useCallback(
    (onChange) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    [query]
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  );
};

export default useMediaQuery;

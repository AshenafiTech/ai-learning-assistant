import { useEffect, useEffectEvent, useState } from "react";

/**
 * Milliseconds left until `deadline` (ISO string), ticking twice a second; null without a deadline.
 * `onTick(remainingMs)` runs on every tick (for the warning and the auto-submit at 0).
 * `clockOffsetMs` (server time minus device time) corrects for a device clock that is wrong.
 */
const useCountdown = (deadline, onTick, clockOffsetMs = 0) => {
  // The deadline in this device's clock
  const end = deadline ? new Date(deadline).getTime() - clockOffsetMs : null;
  const [now, setNow] = useState(() => Date.now());
  const tickEvent = useEffectEvent((remaining) => onTick?.(remaining));

  useEffect(() => {
    if (!end) return undefined;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      tickEvent(end - current);
    };
    const first = setTimeout(tick, 0);
    const interval = setInterval(tick, 500);
    return () => {
      clearTimeout(first);
      clearInterval(interval);
    };
  }, [end]);

  return end ? Math.max(0, end - now) : null;
};

export default useCountdown;

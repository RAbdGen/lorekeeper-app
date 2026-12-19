import { useEffect, useState } from 'react';

/**
 * `value`, `delayMs` after it last changed.
 *
 * Used instead of `useDeferredValue` for the grimoire search: a deferred value
 * renders in a time-sliced pass that can yield before committing, and FlashList
 * mutates its layout table during render, so a scroll event landing in that gap
 * hits stale sticky indices. A timer-driven `setState` renders and commits in
 * one uninterrupted task.
 */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

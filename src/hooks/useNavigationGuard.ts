import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

/**
 * Runs a navigation once until the screen is focused again: a quick second
 * tap would push the same screen twice, and the origin pickers count the
 * screens to dismiss. A ref, not a state: it must be set before the next tap.
 */
export function useNavigationGuard(): (navigate: () => void) => void {
  const leaving = useRef(false);
  useFocusEffect(
    useCallback(() => {
      leaving.current = false;
    }, []),
  );
  return useCallback((navigate) => {
    if (leaving.current) return;
    leaving.current = true;
    navigate();
  }, []);
}

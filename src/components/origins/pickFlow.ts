import { useCallback, useEffect, useRef } from 'react';

import { closePickRequest, deliverPick, hasPickRequest, openPickRequest, type PickResult } from '@/features/origins';
import { useScreenExit } from '@/hooks/useScreenExit';

/**
 * Picker side of the pick channel: `pickMode` when a form waits for this
 * screen's answer (otherwise the detail is read-only, opened from a sheet);
 * `choose` hands the answer over and dismisses the `depth` picker screens
 * above the form. It does neither (false) when the answer was already given, or
 * when this screen is not on top any more: the user went back during a save, and
 * the pickers still open must be able to answer.
 */
export function usePickFlow(requestId: string | undefined, depth: number) {
  const { isHere, leave } = useScreenExit();
  const pickMode = hasPickRequest(requestId);
  const choose = useCallback(
    (result: PickResult): boolean => {
      // A request is answered once: a second tap must not dismiss the form too.
      if (!isHere() || !deliverPick(requestId, result)) return false;
      return leave(depth);
    },
    [requestId, depth, isHere, leave],
  );
  return { pickMode, choose };
}

/**
 * Asking side: opens a request for each picker it launches (closing the previous one), and closes the
 * last one when the screen goes away.
 */
export function usePickRequests(): (handler: (result: PickResult) => void) => string {
  const current = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (current.current) closePickRequest(current.current);
    },
    [],
  );
  return useCallback((handler) => {
    if (current.current) closePickRequest(current.current);
    current.current = openPickRequest(handler);
    return current.current;
  }, []);
}

import { useNavigation, useRoute } from 'expo-router';
import { useMemo } from 'react';

import { leaveScreen, type ExitNavigation } from './screenExit';

export interface ScreenExit {
  /** Whether this screen is the one on top, read when called (never during render). */
  isHere: () => boolean;
  /** Closes this screen and the `count - 1` ones under it; false, and nothing, when it is not on top any more. */
  leave: (count?: number) => boolean;
}

/** To leave the screen after an `await`, see `screenExit.ts`. */
export function useScreenExit(): ScreenExit {
  const navigation = useNavigation() as ExitNavigation;
  const { key } = useRoute();
  return useMemo(
    () => ({ isHere: () => navigation.isFocused(), leave: (count) => leaveScreen(navigation, key, count) }),
    [navigation, key],
  );
}

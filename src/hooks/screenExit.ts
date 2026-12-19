/**
 * Leaving a screen after an `await` (a save, a deletion). In the meantime the user may have gone back:
 * `router.dismiss(n)` and `router.back()` would then close whatever screen is on top, the character form
 * and its draft included.
 */
export interface ExitNavigation {
  isFocused(): boolean;
  getState(): { key: string };
  dispatch(action: PopAction): void;
}

export interface PopAction {
  type: 'POP';
  payload: { count: number };
  source: string;
  target: string;
}

/**
 * Closes this screen and the `count - 1` ones under it, only if it is still the one on top. The pop starts
 * from this route (`source` in `target`): if a "back" is already queued but not applied yet, the stack
 * router no longer finds the route and ignores it. False when the screen is not there any more.
 */
export function leaveScreen(navigation: ExitNavigation, routeKey: string, count = 1): boolean {
  if (!navigation.isFocused()) return false;
  navigation.dispatch({ type: 'POP', payload: { count }, source: routeKey, target: navigation.getState().key });
  return true;
}

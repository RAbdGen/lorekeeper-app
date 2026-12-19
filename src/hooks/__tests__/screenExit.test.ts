import { StackRouter } from 'expo-router/build/react-navigation/routers/StackRouter';

import { leaveScreen, type PopAction } from '../screenExit';

/** The real stack router of expo-router, with the screens a picker puts above the character form. */
const router = StackRouter({});
const options = { routeNames: ['tabs', 'edit', 'pick', 'detail', 'custom'], routeParamList: {}, routeGetIdList: {} };
const stack = (...names: string[]) => ({
  stale: false as const,
  type: 'stack' as const,
  key: 'stack-1',
  index: names.length - 1,
  routeNames: options.routeNames,
  routes: names.map((name) => ({ key: `${name}-key`, name })),
  preloadedRoutes: [],
});
type State = ReturnType<typeof stack>;

/** Names left after an action, null when the router ignores it. */
function after(state: State, action: Partial<PopAction>): string[] | null {
  const result = router.getStateForAction(state as never, action as never, options) as unknown as { state?: State } | null | symbol;
  return result && typeof result === 'object' && result.state ? result.state.routes.map((r) => r.name) : null;
}

/** A screen whose focus and state are `state`; `applied` is the state the queue really applies the action to. */
function leave(state: State, routeKey: string, count?: number, applied = state) {
  let left: string[] | null | undefined;
  const ok = leaveScreen(
    {
      isFocused: () => state.routes[state.index].key === routeKey,
      getState: () => state,
      dispatch: (action) => {
        left = after(applied, action);
      },
    },
    routeKey,
    count,
  );
  return { ok, left };
}

describe('leaveScreen', () => {
  it('closes the picker screens above the form', () => {
    expect(leave(stack('tabs', 'edit', 'pick', 'detail'), 'detail-key', 2)).toEqual({ ok: true, left: ['tabs', 'edit'] });
    expect(leave(stack('tabs', 'edit'), 'edit-key')).toEqual({ ok: true, left: ['tabs'] });
  });

  it('does nothing when the user went back meanwhile', () => {
    // What a plain `router.dismiss(2)` does then: the form is gone, with its draft.
    expect(after(stack('tabs', 'edit', 'pick'), { type: 'POP', payload: { count: 2 } })).toEqual(['tabs']);
    expect(leave(stack('tabs', 'edit', 'pick'), 'custom-key', 2)).toEqual({ ok: false, left: undefined });
    expect(leave(stack('tabs', 'edit'), 'custom-key', 2)).toEqual({ ok: false, left: undefined });
  });

  it('does nothing under a screen pushed meanwhile', () => {
    expect(leave(stack('tabs', 'edit', 'pick'), 'edit-key')).toEqual({ ok: false, left: undefined });
  });

  it('is ignored by the router when a "back" queued before it is applied first', () => {
    const seen = stack('tabs', 'edit', 'pick', 'custom');
    expect(leave(seen, 'custom-key', 2, stack('tabs', 'edit', 'pick'))).toEqual({ ok: true, left: null });
  });
});

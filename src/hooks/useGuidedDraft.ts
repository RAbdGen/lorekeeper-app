import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { DraftWriter, saveDraft, type ChangeKind, type DraftState, type GuidedDraft, type WriterStatus } from '@/features/creation';

export interface UseGuidedDraft {
  state: DraftState;
  /** Changes the draft and stores it; the same object back means no change. */
  change: (make: (state: DraftState) => DraftState, kind: ChangeKind) => void;
  /** Whether the newest state is stored. */
  status: WriterStatus;
  writer: DraftWriter<DraftState>;
}

/** The draft on screen, stored as it changes, when the app leaves the foreground and when the screen goes. */
export function useGuidedDraft(draft: GuidedDraft): UseGuidedDraft {
  const db = useSQLiteContext();
  const { id } = draft;
  const [state, setState] = useState<DraftState>({ step: draft.step, choices: draft.choices });
  const [status, setStatus] = useState<WriterStatus>('saved');
  const [writer] = useState(() => new DraftWriter<DraftState>((value) => saveDraft(db, id, value), setStatus));
  // Two changes before the next render build on each other.
  const latest = useRef(state);

  const change = useCallback<UseGuidedDraft['change']>(
    (make, kind) => {
      const next = make(latest.current);
      if (next === latest.current) return;
      latest.current = next;
      setState(next);
      writer.set(next, kind);
    },
    [writer],
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') void writer.flush();
    });
    return () => {
      subscription.remove();
      void writer.flush();
    };
  }, [writer]);

  return { state, change, status, writer };
}

import { useCallback, useSyncExternalStore } from 'react';
import { coachingStore } from './index';

// Same names as react-redux so the ported LMS screens read unchanged, but bound to the coaching
// store without a <Provider>, so the school app's Provider and store stay untouched.
// Selectors must return stored references (s.auth, s.auth.user), never new objects.
export function useSelector(selector) {
  const read = useCallback(() => selector(coachingStore.getState()), [selector]);
  return useSyncExternalStore(coachingStore.subscribe, read, read);
}

export const useDispatch = () => coachingStore.dispatch;

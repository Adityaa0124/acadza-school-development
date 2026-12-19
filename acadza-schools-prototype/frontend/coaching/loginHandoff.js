import { TOKEN_KEY } from './services/api';

export const COACHING_HOME = '/coaching';

// The shared login (POST /user/login) falls back to coaching users and tags the answer with
// orgType 'coaching' (top level, on the user, or both). Those sessions belong to the coaching area.
export function isCoachingLogin(data) {
  return data?.orgType === 'coaching' || data?.user?.orgType === 'coaching';
}

// Keeps the coaching token apart from the school cookies; the coaching shell reads it from here.
export function startCoachingSession(token, win = window) {
  win.localStorage.setItem(TOKEN_KEY, token);
}

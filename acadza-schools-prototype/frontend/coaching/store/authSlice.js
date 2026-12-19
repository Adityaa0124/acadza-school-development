import { api } from '../services/endpoints';
import { TOKEN_KEY } from '../services/api';

// Plain redux (the school app uses redux 4 + redux-thunk, not Redux Toolkit).
// asyncThunk mirrors createAsyncThunk: the thunk dispatches pending, then fulfilled or rejected,
// and returns that final action, so callers and tests can read it.
const REJECT = Symbol('reject');
const rejectWithValue = (payload) => ({ [REJECT]: true, payload });

function asyncThunk(type, run) {
  const pending = () => ({ type: `${type}/pending` });
  const fulfilled = (payload) => ({ type: `${type}/fulfilled`, payload });
  const rejected = (payload, error) => ({ type: `${type}/rejected`, payload, error });
  const creator = (arg) => async (dispatch, getState) => {
    dispatch(pending());
    let action;
    try {
      const result = await run(arg, { rejectWithValue, dispatch, getState });
      action = result && result[REJECT] ? rejected(result.payload) : fulfilled(result);
    } catch (err) {
      action = rejected(undefined, { message: err?.message });
    }
    dispatch(action);
    return action;
  };
  creator.pending = { type: `${type}/pending` };
  creator.fulfilled = { type: `${type}/fulfilled`, match: (a) => a?.type === `${type}/fulfilled` };
  creator.rejected = { type: `${type}/rejected`, match: (a) => a?.type === `${type}/rejected` };
  return creator;
}

export const bootstrapAuth = asyncThunk('coachingAuth/bootstrap', async (_, { rejectWithValue: reject }) => {
  if (!window.localStorage.getItem(TOKEN_KEY)) return null;
  try {
    return await api.me();
  } catch (err) {
    // Only a rejected sign-in ends the session; a network or server error keeps the token for a retry.
    if (err.status !== 401 && err.status !== 403) return reject({ message: err.message });
    window.localStorage.removeItem(TOKEN_KEY);
    return null;
  }
});

export const loadSettings = asyncThunk('coachingAuth/loadSettings', () => api.publicSettings());

const LOGOUT = 'coachingAuth/logout';
export const logout = () => ({ type: LOGOUT });

const initialState = { user: null, status: 'idle', error: null, settings: { coachingName: '', hasLogo: false } };

export default function reducer(state = initialState, action) {
  switch (action.type) {
    case bootstrapAuth.pending.type: return { ...state, status: 'loading', error: null };
    case bootstrapAuth.rejected.type: return { ...state, status: 'error', error: action.payload || { message: 'Something went wrong. Please try again.' } };
    case bootstrapAuth.fulfilled.type: return { ...state, user: action.payload, status: 'ready' };
    case loadSettings.fulfilled.type: return { ...state, settings: action.payload || initialState.settings };
    case LOGOUT: return { ...state, user: null };
    default: return state;
  }
}

// The token lives outside Redux, so it is removed here and not in the reducer.
export const logoutUser = () => (dispatch) => {
  window.localStorage.removeItem(TOKEN_KEY);
  dispatch(logout());
};

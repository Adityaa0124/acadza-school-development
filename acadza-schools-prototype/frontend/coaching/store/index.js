import { createStore, combineReducers, applyMiddleware } from 'redux';
import thunk from 'redux-thunk';
import auth from './authSlice';

// The coaching area's own store, separate from the school store in redux/Store. It is a module
// singleton so the signed-in coaching user survives page changes (each pages-router page remounts).
export const makeStore = () => createStore(combineReducers({ auth }), applyMiddleware(thunk));
export const coachingStore = makeStore();

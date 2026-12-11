import { configureStore, type Middleware } from "@reduxjs/toolkit";
import { api } from "@/services/api";
import { authenticationApi } from "@/services/authentication-api";
import { authSlice } from "@/features/auth/auth-slice";
import { profileSlice } from "@/features/profile/profile-slice";
import { uiSlice } from "@/features/ui/ui-slice";
import { notificationSlice, resetNotificationUi } from "@/features/collaboration/notification-slice";
import { sessionCleared, sessionEstablished } from "./session-actions";
import type { User } from "@/types/auth";

const sessionIsolation: Middleware<unknown, { auth: ReturnType<typeof authSlice.reducer> }> = (store) => (next) => (action) => {
  const previousId = store.getState().auth.userId;
  const result = next(action);
  if (sessionCleared.match(action) || (sessionEstablished.match(action) && previousId !== action.payload.id)) {
    store.dispatch(api.util.resetApiState());
    store.dispatch(resetNotificationUi());
  }
  return result;
};

export function makeStore(initialUser?: User) {
  const store = configureStore({
    reducer: {
      auth: authSlice.reducer, profile: profileSlice.reducer, ui: uiSlice.reducer, notificationUi: notificationSlice.reducer,
      [api.reducerPath]: api.reducer, [authenticationApi.reducerPath]: authenticationApi.reducer,
    },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(sessionIsolation, api.middleware, authenticationApi.middleware),
  });
  if (initialUser) store.dispatch(sessionEstablished(initialUser));
  return store;
}
export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];

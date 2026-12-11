import { createSlice, isAnyOf } from "@reduxjs/toolkit";
import { sessionCleared, sessionEstablished, sessionExpired } from "@/store/session-actions";

interface AuthState {
  status: "unknown" | "authenticated" | "anonymous";
  userId: string | null;
}
const initialState: AuthState = { status: "unknown", userId: null };

export const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(sessionEstablished, (state, { payload }) => {
      state.status = "authenticated";
      state.userId = payload.id;
    }).addMatcher(isAnyOf(sessionCleared, sessionExpired), (state) => {
      state.status = "anonymous";
      state.userId = null;
    });
  },
});

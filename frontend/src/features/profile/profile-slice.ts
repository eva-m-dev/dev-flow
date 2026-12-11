import { createSlice, isAnyOf } from "@reduxjs/toolkit";
import type { User } from "@/types/auth";
import { sessionCleared, sessionEstablished, sessionExpired } from "@/store/session-actions";

interface ProfileState { user: User | null }
const initialState: ProfileState = { user: null };

export const profileSlice = createSlice({
  name: "profile",
  initialState,
  reducers: {
    profileDetailsUpdated: (state, { payload }: { payload: Pick<User, "id" | "name" | "avatarUrl"> }) => {
      if (state.user?.id === payload.id) {
        state.user.name = payload.name;
        state.user.avatarUrl = payload.avatarUrl;
      }
    },
    themeUpdated: (state, { payload }: { payload: Pick<User, "id" | "theme"> }) => {
      if (state.user?.id === payload.id) state.user.theme = payload.theme;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(sessionEstablished, (state, { payload }) => { state.user = payload; })
      .addMatcher(isAnyOf(sessionCleared, sessionExpired), (state) => { state.user = null; });
  },
});
export const { profileDetailsUpdated, themeUpdated } = profileSlice.actions;

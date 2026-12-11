import { createSlice, isAnyOf, type PayloadAction } from "@reduxjs/toolkit";
import { sessionCleared, sessionExpired } from "@/store/session-actions";

type NotificationFilter = "all" | "unread";
const initialState: { filter: NotificationFilter } = { filter: "all" };

export const notificationSlice = createSlice({
  name: "notificationUi",
  initialState,
  reducers: {
    filterChanged(state, action: PayloadAction<NotificationFilter>) { state.filter = action.payload; },
    resetNotificationUi: () => initialState,
  },
  extraReducers: (builder) => {
    builder.addMatcher(isAnyOf(sessionCleared, sessionExpired), () => initialState);
  },
});

export const { filterChanged, resetNotificationUi } = notificationSlice.actions;

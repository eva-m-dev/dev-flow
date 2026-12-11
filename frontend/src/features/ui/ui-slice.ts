import { createSlice } from "@reduxjs/toolkit";
import { sessionCleared } from "@/store/session-actions";

export const uiSlice = createSlice({
  name: "ui",
  initialState: { sidebarCollapsed: false },
  reducers: { toggleSidebar: (state) => { state.sidebarCollapsed = !state.sidebarCollapsed; } },
  extraReducers: (builder) => { builder.addCase(sessionCleared, (state) => { state.sidebarCollapsed = false; }); },
});
export const { toggleSidebar } = uiSlice.actions;

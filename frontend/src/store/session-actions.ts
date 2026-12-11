import { createAction } from "@reduxjs/toolkit";
import type { User } from "@/types/auth";

export const sessionEstablished = createAction<User>("session/established");
export const sessionCleared = createAction("session/cleared");
// Keep an expired request's rejection intact; the next established session clears old caches.
export const sessionExpired = createAction("session/expired");

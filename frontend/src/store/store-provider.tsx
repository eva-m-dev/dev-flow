"use client";

import { useState } from "react";
import { Provider } from "react-redux";
import { makeStore } from "./store";
import type { User } from "@/types/auth";

export function StoreProvider({ children, initialUser }: { children: React.ReactNode; initialUser?: User }) {
  const [store] = useState(() => makeStore(initialUser));
  return <Provider store={store}>{children}</Provider>;
}

"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_LOCALE, getMessages, type Locale, type Messages } from "./index";

const Context = createContext<{ locale: Locale; t: Messages }>({ locale: DEFAULT_LOCALE, t: getMessages(DEFAULT_LOCALE) });

/** Client components receive only the texts of the current language. */
export const MessagesProvider = ({ locale, t, children }: { locale: Locale; t: Messages; children: ReactNode }) => (
  <Context value={{ locale, t }}>{children}</Context>
);

export const useMessages = () => useContext(Context);

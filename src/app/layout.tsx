import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { MessagesProvider } from "@/lib/i18n/client";
import { getTranslations } from "@/lib/i18n/server";
import "./globals.css";

export const metadata: Metadata = { icons: { icon: "/favicon.svg" } };
export const viewport: Viewport = { colorScheme: "light dark" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { locale, t } = await getTranslations();
  return (
    <html lang={locale}>
      <body>
        <MessagesProvider locale={locale} t={t}>
          {children}
        </MessagesProvider>
      </body>
    </html>
  );
}

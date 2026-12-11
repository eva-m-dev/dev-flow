import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "DevFlow | Developer project management",
  description: "A developer-focused workspace for projects, tasks, and team collaboration.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <body className="flex min-h-full flex-col"><Providers>{children}</Providers></body>
    </html>
  );
}

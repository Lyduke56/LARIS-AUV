import type { Metadata } from "next";
// Geist Sans and Geist Mono are installed from npm and bundled into the
// build, so the dashboard looks the same with no internet on the boat.
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import { AppShell } from "@/components/shell/AppShell";
import { LinkProvider } from "@/components/shell/LinkProvider";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: "LARIS Topside",
  description: "LARIS semi-AUV topside dashboard",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full">
        <LinkProvider>
          <AppShell>{children}</AppShell>
        </LinkProvider>
        <Toaster position="bottom-right" closeButton theme="dark" />
      </body>
    </html>
  );
}

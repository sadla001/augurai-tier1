import type { Metadata, Viewport } from "next";
import { InstallProvider } from "@/components/install";
import "@fontsource-variable/inter";
import "@fontsource-variable/fraunces";
import "./globals.css";

export const viewport: Viewport = { themeColor: "#154f39", viewportFit: "cover" };

export const metadata: Metadata = {
  title: "AUGURAI · Layer farm management",
  description: "Daily records, flock health, feed and sales for your layer farm.",
  manifest: "/manifest.json",
  applicationName: "AUGURAI",
  appleWebApp: { capable: true, title: "AUGURAI", statusBarStyle: "default" },
  icons: { apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }] },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased"><InstallProvider>{children}</InstallProvider></body>
    </html>
  );
}

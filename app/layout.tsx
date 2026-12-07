import { Metadata, Viewport } from "next";
import "./globals.css";
import ClientLayout from "./ClientLayout"; 
import OfflineBanner from "./OfflineBanner"; // adjust path to wherever you save OfflineBanner.tsx

export const metadata: Metadata = {
title: "Bangalore Collective",
description: "Curating elegance through fashion, redefining the modern Bangalore aesthetic.",
icons: {
icon: "/banglorecollectivelogo.jpg", 
apple: "/banglorecollectivelogo.jpg",
  },
};

// viewport-fit=cover lets the iOS app web view report env(safe-area-inset-top).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
return (
<html lang="en">
<body className="h-screen flex overflow-hidden bg-white dark:bg-slate-950">
<OfflineBanner />
<ClientLayout>{children}</ClientLayout>
</body>
</html>
  );
}
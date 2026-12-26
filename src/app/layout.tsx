import { ClerkProvider } from "@clerk/nextjs";
import { shadcn } from "@clerk/ui/themes";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { AccountSettingsProvider } from "@/contexts/AccountSettingsContext";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "dark",
  themeColor: "#000000",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://bracket.build"),
  title: "bracket.build | NFL & College Football Schedules and Picks",
  description: "Follow NFL and college football schedules, live scores, and playoff predictions.",
  applicationName: "bracket.build",
  authors: [{ name: "bracket.build" }],
  keywords: ["NFL", "playoffs", "bracket", "Super Bowl", "predictions", "football", "2025", "2026"],
  openGraph: {
    title: "bracket.build | NFL & College Football Schedules and Picks",
    description:
      "Follow NFL and college football schedules, live scores, and playoff brackets in one place.",
    type: "website",
    siteName: "bracket.build",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "bracket.build | NFL & College Football Schedules and Picks",
    description:
      "Follow NFL and college football schedules, live scores, and playoff brackets in one place.",
  },
  appleWebApp: {
    capable: true,
    title: "bracket.build",
    statusBarStyle: "black-translucent",
  },
  other: {
    "msapplication-TileColor": "#000000",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}>
        <ClerkProvider
          signInUrl="/sign-in"
          signUpUrl="/sign-up"
          signInFallbackRedirectUrl="/"
          signUpFallbackRedirectUrl="/"
          appearance={{
            theme: shadcn,
            elements: {
              // Keep account modals out from under the PWA status bar and home indicator.
              modalBackdrop: {
                boxSizing: "border-box",
                paddingTop: "env(safe-area-inset-top, 0px)",
                paddingBottom: "env(safe-area-inset-bottom, 0px)",
              },
              formFieldInput: { minHeight: "44px", fontSize: "16px" },
              formButtonPrimary: { minHeight: "44px", touchAction: "manipulation" },
              socialButtonsIconButton: {
                minHeight: "44px",
                minWidth: "44px",
                touchAction: "manipulation",
              },
            },
          }}
        >
          <AccountSettingsProvider>{children}</AccountSettingsProvider>
          {/* Position toaster at top on mobile to avoid fixed bottom bar, bottom-right on desktop */}
          <Toaster richColors position="top-center" />
          <Analytics />
          <SpeedInsights />
        </ClerkProvider>
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import { getSettings } from "@/lib/data/queries";
import "./globals.css";

export const metadata: Metadata = {
  title: "Family Debt Ledger",
  description:
    "Track family debts, installments, monthly minimums, interest, and excess payment payoff plans.",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const settings = await getSettings();
  const htmlClass = settings.theme === "dark" ? "dark" : "";

  return (
    <html lang={settings.language} className={htmlClass} suppressHydrationWarning>
      <head>
        {settings.theme === "system" && (
          <script
            dangerouslySetInnerHTML={{
              __html: `(function(){try{if(window.matchMedia('(prefers-color-scheme: dark)').matches){document.documentElement.classList.add('dark');}}catch(e){}})();`,
            }}
          />
        )}
      </head>
      <body>
        <AppShell settings={settings}>{children}</AppShell>
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { ThemeProvider } from "@/components/site-header";

export const metadata: Metadata = {
  title: { default: "RAG Studio — Knowledge, retrieved.", template: "%s · RAG Studio" },
  description: "Explore document chunking, embeddings, semantic search, and retrieved context with local AI.",
};

const initialTheme = `try {
  const theme = JSON.parse(localStorage.getItem("rag-studio-preferences") || "{}").state?.theme || "dark";
  document.documentElement.dataset.theme = theme === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : theme;
} catch {}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" data-theme="dark" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: initialTheme }} /></head>
    <body>
      <a className="skip-link" href="#main">Skip to content</a>
      <ThemeProvider />
      {children}
    </body>
  </html>;
}

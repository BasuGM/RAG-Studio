"use client";

import { Database, Laptop, Moon, Settings2, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { CHAT_MODEL, type Health } from "@/lib/contracts";
import { preferences, type Theme } from "./preferences";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";

export function ThemeProvider() {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const { theme } = preferences.getState();
      document.documentElement.dataset.theme = theme === "system" ? (media.matches ? "dark" : "light") : theme;
    };
    const unsubscribe = preferences.subscribe(apply);
    void preferences.persist.rehydrate();
    media.addEventListener("change", apply);
    apply();
    return () => {
      unsubscribe();
      media.removeEventListener("change", apply);
    };
  }, []);
  return null;
}

export function Wordmark() {
  return <Link href="/" className="wordmark" aria-label="RAG Studio home">
    <span className="wordmark-icon"><Database size={16} strokeWidth={2.3} /></span>
    <span>RAG<span className="wordmark-accent"> Studio</span></span>
  </Link>;
}

export function SiteHeader({ health, studio = false, settings, onRefresh }:
  { health?: Health; studio?: boolean; settings?: ReactNode; onRefresh?: () => void }) {
  const path = usePathname();
  const theme = preferences((state) => state.theme);
  const setTheme = preferences((state) => state.setTheme);
  const Icon = theme === "dark" ? Moon : theme === "light" ? Sun : Laptop;
  return (
    <header className="site-header">
      <div className={studio ? "header-inner header-wide" : "header-inner"}>
        <Wordmark />
        <nav className="site-nav" aria-label="Main navigation">
          <Link href="/studio" aria-current={path === "/studio" ? "page" : undefined}>Studio</Link>
          <Link href="/learn" aria-current={path === "/learn" ? "page" : undefined}>Learn</Link>
        </nav>
        <div className="header-actions">
          {studio && <span className="connection" data-state={health?.connected
            ? (health.chat && health.embeddingDigest ? "ready" : "missing") : "offline"}>
            <span className="status-dot" />
            <span className="connection-label">{health ? (health.connected ? (health.chat && health.embeddingDigest ? "Ollama connected" : "Models needed")
              : "Ollama offline") : "Checking Ollama"}</span>
          </span>}
          {studio && <span className="header-model">{CHAT_MODEL}</span>}
          <label className="theme-control" title="Color theme">
            <Icon size={17} aria-hidden="true" />
            <select aria-label="Color theme" value={theme} onChange={(event) => setTheme(event.target.value as Theme)}>
              <option value="light">Light</option><option value="dark">Dark</option><option value="system">System</option>
            </select>
          </label>
          {studio && <Dialog>
            <DialogTrigger asChild><Button size="icon" variant="ghost" aria-label="Settings" title="Settings">
              <Settings2 size={18} />
            </Button></DialogTrigger>
            <DialogContent>
              <DialogTitle className="dialog-title">Studio settings</DialogTitle>
              <DialogDescription className="dialog-description">Manage the local Ollama connection and knowledge base.</DialogDescription>
              <div className="settings-section">
                <h3>Ollama models</h3>
                <p>{health?.connected ? "The local server is connected." : "Start the Ollama app or run ollama serve."}</p>
                <pre className="code">{`ollama pull all-minilm    ${health?.embeddingDigest ? "# installed" : ""}\nollama pull qwen2.5:1.5b  ${health?.chat ? "# installed" : ""}`}</pre>
                <Button size="small" onClick={onRefresh}>Check connection</Button>
              </div>
              {settings}
            </DialogContent>
          </Dialog>}
        </div>
      </div>
    </header>
  );
}

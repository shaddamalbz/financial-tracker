import * as React from "react";
import { PlusIcon } from "../ds";
import { getData, refreshPrices, useData, useReady } from "./data/store";
import { quoteKey } from "./data/invest";
import { Accounts } from "./screens/Accounts";
import { Activity } from "./screens/Activity";
import { Home } from "./screens/Home";
import { Onboarding } from "./screens/Onboarding";
import { Settings } from "./screens/Settings";
import { TxnSheet, type Draft } from "./sheets/TxnSheet";
import { GearIcon, HomeIcon, ListIcon, WalletIcon } from "./ui/icons";
import { Toaster } from "./ui/toast";
import { setBurstsEnabled } from "../theme/mangaFx";

/* App shell: four tabs + the center "+" button, one transaction sheet.
   The tab lives in the URL hash so Android's back button and reloads keep
   your place. */

type Tab = "home" | "activity" | "accounts" | "settings";
const TABS: Tab[] = ["home", "activity", "accounts", "settings"];

function readTab(): Tab {
  const h = location.hash.slice(1) as Tab;
  return TABS.includes(h) ? h : "home";
}

export function App() {
  const ready = useReady();
  const data = useData();
  const [tab, setTabState] = React.useState<Tab>(readTab);
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const { theme, sfx, onboarded } = data.settings;

  // Home-screen shortcut "Add expense" opens with #add
  React.useEffect(() => {
    if (ready && onboarded && location.hash === "#add") {
      history.replaceState(null, "", location.pathname);
      setDraft({ type: "expense" });
    }
  }, [ready, onboarded]);

  React.useEffect(() => {
    const onHash = () => setTabState(readTab());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const setTab = (t: Tab) => {
    if (t === tab) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    location.hash = t === "home" ? "" : t;
    setTabState(t);
    window.scrollTo(0, 0);
  };

  React.useEffect(() => {
    const root = document.documentElement;
    if (theme === "system") delete root.dataset.theme;
    else root.dataset.theme = theme;
    try {
      localStorage.setItem("kas-theme", theme);
    } catch {
      /* preference just won't apply before first paint */
    }
  }, [theme]);

  React.useEffect(() => {
    setBurstsEnabled(sfx);
  }, [sfx]);

  // Prices: refresh on open, on coming back to the app, on reconnect, and
  // every few minutes while open, whenever the last ones are 10+ min old.
  React.useEffect(() => {
    if (!ready || !onboarded) return;
    const maybe = () => {
      const { holdings, quotes } = getData().settings;
      const keys = holdings.filter((h) => h.kind !== "other").map(quoteKey);
      if (!keys.length || !navigator.onLine || document.visibilityState !== "visible") return;
      const oldest = Math.min(...keys.map((k) => quotes[k]?.at ?? 0));
      if (Date.now() - oldest > 10 * 60_000) void refreshPrices();
    };
    maybe();
    const timer = setInterval(maybe, 5 * 60_000);
    document.addEventListener("visibilitychange", maybe);
    window.addEventListener("online", maybe);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", maybe);
      window.removeEventListener("online", maybe);
    };
  }, [ready, onboarded]);

  // Onboarding → dashboard (or erase → onboarding): start at the top
  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [onboarded]);

  if (!ready) return null;
  if (!onboarded)
    return (
      <>
        <Onboarding />
        <Toaster />
      </>
    );

  return (
    <>
      <main className="main">
        {tab === "home" && (
          <Home
            onAdd={setDraft}
            onSeeAll={() => setTab("activity")}
            onAccounts={() => setTab("accounts")}
            onBackup={() => {
              setTab("settings");
              requestAnimationFrame(() => document.getElementById("backup")?.scrollIntoView({ behavior: "smooth" }));
            }}
          />
        )}
        {tab === "activity" && <Activity onOpen={setDraft} />}
        {tab === "accounts" && <Accounts onAdd={setDraft} />}
        {tab === "settings" && <Settings />}
      </main>

      <nav className="nav" aria-label="Main">
        <NavItem tab="home" current={tab} onSelect={setTab} icon={<HomeIcon />} label="Home" />
        <NavItem tab="activity" current={tab} onSelect={setTab} icon={<ListIcon />} label="Activity" />
        <button type="button" className="nav-add" aria-label="Add transaction" onClick={() => setDraft({ type: "expense" })}>
          <PlusIcon size={28} />
        </button>
        <NavItem tab="accounts" current={tab} onSelect={setTab} icon={<WalletIcon />} label="Accounts" />
        <NavItem tab="settings" current={tab} onSelect={setTab} icon={<GearIcon />} label="Settings" />
      </nav>

      <TxnSheet draft={draft} onClose={() => setDraft(null)} />
      <Toaster />
    </>
  );
}

function NavItem({ tab, current, onSelect, icon, label }: { tab: Tab; current: Tab; onSelect: (t: Tab) => void; icon: React.ReactNode; label: string }) {
  return (
    <button type="button" className="nav-item" aria-current={tab === current ? "page" : undefined} onClick={() => onSelect(tab)}>
      <span className="nav-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="nav-label">{label}</span>
    </button>
  );
}

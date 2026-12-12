import { useEffect, useState, type ReactNode } from "react";
import { LockScreen } from "@/components/lock-screen";
import { clearUnlock, needsUnlock } from "@/lib/lock";
import { useSecurityPreferences } from "@/lib/security-preferences";

const PUBLIC_PATHS = ["/company", "/privacy", "/terms", "/about", "/security", "/changelog", "/fonts"];

/** Device-local privacy gate; it is not authorization for public chain data. */
export function LockGate({ children, pathname }: { children: ReactNode; pathname: string }) {
  const security = useSecurityPreferences();
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const [locked, setLocked] = useState<boolean | null>(null);
  const [checkedPath, setCheckedPath] = useState<string | null>(null);
  useEffect(() => {
    const check = () => {
      setLocked(isPublic ? false : needsUnlock());
      setCheckedPath(pathname);
    };
    check();
    window.addEventListener("aurion-account", check);
    window.addEventListener("storage", check);
    return () => {
      window.removeEventListener("aurion-account", check);
      window.removeEventListener("storage", check);
    };
  }, [pathname, isPublic]);
  useEffect(() => {
    if (!security.autoLock || isPublic) return;
    let lastActivity = Date.now();
    const touch = () => { lastActivity = Date.now(); };
    const check = () => {
      if (Date.now() - lastActivity < security.autoLock * 60_000 || locked) return;
      if (!localStorage.getItem("aurion.account") || !localStorage.getItem("aurion.keystore")) return;
      clearUnlock();
      setLocked(true);
    };
    const timer = window.setInterval(check, 1000);
    document.addEventListener("pointerdown", touch);
    document.addEventListener("keydown", touch);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("pointerdown", touch);
      document.removeEventListener("keydown", touch);
      document.removeEventListener("visibilitychange", check);
    };
  }, [security.autoLock, isPublic, locked]);
  if (locked === null || checkedPath !== pathname) return null;
  if (locked) return <LockScreen onUnlock={() => setLocked(needsUnlock())} />;
  return <>{children}</>;
}
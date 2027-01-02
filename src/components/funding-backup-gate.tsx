import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { readKeystoreMeta } from "@/lib/keystore";
import { isWalletBackedUp, subscribeRecovery } from "@/lib/recovery";
export function FundingBackupGate({ publicKey, accountId, children }: { publicKey?: string; accountId?: string; children: ReactNode }) {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    const sync = () => {
      const meta = readKeystoreMeta();
      const key = publicKey ?? (meta?.accountId === accountId ? meta?.publicKey : null);
      // External/watch-only wallets keep their own backup responsibility.
      setAllowed(!key || isWalletBackedUp(key));
    };
    sync(); return subscribeRecovery(sync);
  }, [publicKey, accountId]);
  if (!allowed) return <section role="alert" className="panel p-4"><h2>Verify your backup before receiving funds</h2><p className="mt-2 text-sm">Your address and QR code stay hidden until your recovery words or encrypted backup are checked.</p><Link to="/recovery" className="mt-3 inline-block text-primary">Verify backup</Link></section>;
  return <>{children}</>;
}

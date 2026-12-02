import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { readKeystoreMeta } from "@/lib/keystore";
import { isBackupReminderVisible, snoozeBackupReminder, subscribeRecovery } from "@/lib/recovery";

/** Calm, snoozable reminder shown on Home until the active device wallet has a verified backup. */
export function BackupReminder({ accountId }: { accountId: string }) {
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const sync = () => {
      const meta = readKeystoreMeta();
      const key = meta && meta.accountId === accountId ? meta.publicKey : null;
      setPublicKey(key);
      setVisible(isBackupReminderVisible(key));
    };
    sync();
    return subscribeRecovery(sync);
  }, [accountId]);

  if (!visible || !publicKey) return null;

  return (
    <aside
      aria-label="Backup reminder"
      className="mb-4 rounded-xl border border-destructive/35 bg-destructive/5 p-3.5"
    >
      <div className="flex items-start gap-2.5">
        <ShieldAlert size={16} className="mt-0.5 shrink-0 text-destructive" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">Back up your wallet</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            If you lose this phone, only your backup can restore your HBAR. Save an encrypted backup or verify your recovery phrase in under a minute.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Button asChild size="sm">
              <Link to="/recovery">Back up now</Link>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-xs text-muted-foreground"
              onClick={() => snoozeBackupReminder(publicKey)}
            >
              Remind me later
            </Button>
          </div>
        </div>
      </div>
    </aside>
  );
}
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Shell, Panel, Label, SignButton } from "@/components/aurion";
import { parseTypedAccountId } from "@/lib/recipient";
import { useAccount } from "@/lib/account";
import { armSwitch, deleteSchedule } from "@/lib/signer";
import { audit, checkSend } from "@/lib/guard";
import { discoverSchedules } from "@/lib/schedules";

export const Route = createFileRoute("/legacy")({
  head: () => ({
    meta: [
      { title: "Legacy — Orion" },
      { name: "description", content: "Pick one person to receive your HBAR if you stop checking in for 30 days." },
      { property: "og:title", content: "Legacy — Orion" },
      { property: "og:description", content: "Set a 30-day check-in backup transfer for someone you trust on Hedera." },
      { property: "og:url", content: "https://orion-hedera.app/legacy" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://orion-hedera.app/legacy" }],
  }),
  component: Legacy,
});

type Armed = { scheduleId: string; heir: string; amount: number; expiry: string };
const KEY = "aurion.legacy";
const DAYS = 30;

function Legacy() {
  const { id } = useAccount();
  const [heir, setHeir] = useState("");
  const [amount, setAmount] = useState("");
  const [recovery, setRecovery] = useState("");
  const [armed, setArmed] = useState<Armed | null>(null);
  useEffect(() => { try { setArmed(JSON.parse(localStorage.getItem(KEY) ?? "null")); } catch { /* none */ } }, []);
  const save = (a: Armed | null) => { a ? localStorage.setItem(KEY, JSON.stringify(a)) : localStorage.removeItem(KEY); setArmed(a); };
  // A switch set up on another device lives on Hedera, not on this one: find it so it can be checked in or turned off here.
  const [restoredSwitch, setRestoredSwitch] = useState(false);
  const [lookupFailed, setLookupFailed] = useState(false);
  const findOnHedera = useCallback(async () => {
    if (!id || localStorage.getItem(KEY)) return;
    const result = await discoverSchedules(id);
    const live = result.found.filter((s) => s.kind === "legacy").sort((a, b) => b.at.localeCompare(a.at))[0];
    setLookupFailed(!result.complete && !live);
    if (!live || localStorage.getItem(KEY)) return;
    const found = { scheduleId: live.scheduleId, heir: live.to, amount: live.amount, expiry: live.at };
    localStorage.setItem(KEY, JSON.stringify(found));
    setArmed(found);
    setRestoredSwitch(true);
  }, [id]);
  useEffect(() => { void findOnHedera(); }, [findOnHedera]);
  const heirId = parseTypedAccountId(heir);
  const ready = !!id && !!heirId && Number(amount) > 0 && heirId !== id;
  const daysLeft = armed ? Math.max(0, Math.ceil((new Date(armed.expiry).getTime() - Date.now()) / 86_400_000)) : 0;

  return (
    <Shell title="Legacy">
      <Panel>
        <Label>What the switch does</Label>
        <ul className="space-y-2 text-sm text-muted-foreground">
          <li>You choose one person (your heir) and an amount of HBAR.</li>
          <li>Hedera holds an instruction: "in {DAYS} days, send this HBAR to my heir."</li>
          <li>Each time you tap <span className="text-foreground">Check in</span>, the clock restarts at {DAYS} days.</li>
          <li>If you stop checking in, the payment goes out on its own — even if Orion is gone.</li>
          <li>Keep the HBAR in your account. If the balance is too low on the day, the payment fails.</li>
        </ul>
      </Panel>

      {recovery && <Panel className="mt-4"><p role="alert">{recovery}</p></Panel>}
      {restoredSwitch && <Panel className="mt-4"><p role="status" className="text-sm">Found your switch on Hedera. It was set up on another device and can be checked in or turned off here.</p></Panel>}
      {lookupFailed && !armed && (
        <Panel className="mt-4">
          <p role="alert" className="text-sm">Orion could not check Hedera for a switch set up on another device. Check again before setting up a new one, so you do not end up with two.</p>
          <button type="button" className="mt-3 rounded-lg border border-border px-3 py-2 text-sm" onClick={() => void findOnHedera()}>Check Hedera again</button>
        </Panel>
      )}
      {armed ? (
        <Panel className="mt-4">
          <Label>Switch is on</Label>
          <p className="text-3xl font-semibold tnum">{daysLeft} days left</p>
          <p className="mt-1 text-sm text-muted-foreground tnum">
            {armed.amount} ℏ goes to <span className="font-mono">{armed.heir}</span> on {new Date(armed.expiry).toLocaleDateString()} unless you check in.
          </p>
          <p className="mt-1 font-mono text-xs text-signal">Schedule {armed.scheduleId}</p>
          <div className="mt-4">
            <SignButton accountId={id} verb={`Check in — restart ${DAYS} days`} run={async (pass) => {
              const blocked = await checkSend(id!, armed.heir, armed.amount);
              if (blocked) throw new Error(blocked);
              await deleteSchedule(id!, armed.scheduleId, pass);
              // The old payment is gone on Hedera. Persist that state before the second signature.
              const old = armed;
              save(null);
              setHeir(old.heir); setAmount(String(old.amount));
              setRecovery(`Schedule ${old.scheduleId} was canceled. The switch is off until a replacement is confirmed. Use Set it up to restart it.`);
              const r = await armSwitch(id!, old.heir, old.amount, DAYS, pass);
              setRecovery("");
              save({ ...armed, scheduleId: r.scheduleId, expiry: r.expiry });
              audit({ action: "legacy", detail: `Check in · ${r.scheduleId}`, ok: true, txId: r.txId });
              return r.txId;
            }} done={() => <p className="font-semibold text-success">Checked in. {DAYS} days on the clock.</p>} />
          </div>
          <div className="mt-3">
            <SignButton accountId={id} verb="Turn off the switch" run={async (pass) => {
              await deleteSchedule(id!, armed.scheduleId, pass);
              audit({ action: "legacy", detail: `Disarmed · ${armed.scheduleId}`, ok: true });
              save(null);
              return armed.scheduleId;
            }} done={() => <p className="font-semibold">Switch off. Nothing will be sent.</p>} />
          </div>
        </Panel>
      ) : (
        <Panel className="mt-4">
          <Label>Set it up</Label>
          <p className="mb-1 text-sm">Who gets it?</p>
          <input className="field font-mono tnum" placeholder="Their Hedera account, like 0.0.12345" value={heir} onChange={(e) => setHeir(e.target.value)} />
          <p className="mb-1 mt-4 text-sm">How much HBAR?</p>
          <input className="field tnum" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <p className="mt-4 text-xs text-muted-foreground">
            If you don't check in for {DAYS} days, {amount || "this amount"} ℏ goes to {heir || "your heir"}. Small network fee to set up (under 1 ℏ).
          </p>
          <div className="mt-4">
            {!id ? (
              <p className="text-sm text-muted-foreground"><Link to="/wallet" className="text-signal">Create or connect a wallet</Link> first.</p>
            ) : (
              <SignButton accountId={id} disabled={!ready} verb="Turn on the switch" run={async (pass) => {
                if (!heirId) throw new Error("Enter a Hedera account ID.");
                const blocked = await checkSend(id, heirId, Number(amount));
                if (blocked) throw new Error(blocked);
                const r = await armSwitch(id, heirId, Number(amount), DAYS, pass);
                save({ scheduleId: r.scheduleId, heir: heirId, amount: Number(amount), expiry: r.expiry });
                audit({ action: "legacy", detail: `Armed ${amount} ℏ → ${heirId} · ${r.scheduleId}`, ok: true, txId: r.txId });
                return r.txId;
              }} done={() => <p className="font-semibold text-success">Switch on. {DAYS} days on the clock.</p>} />
            )}
          </div>
        </Panel>
      )}
    </Shell>
  );
}

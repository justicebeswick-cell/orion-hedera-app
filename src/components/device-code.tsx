import { isNativeAndroid } from "@/lib/native";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { checkDeviceCode, DEVICE_CODE_LENGTHS } from "@/lib/passphrase";

export function DeviceCode({ busy, cta, onSubmit }: { busy: boolean; cta: string; onSubmit: (code: string, biometric: boolean) => void }) {
  const [length, setLength] = useState<(typeof DEVICE_CODE_LENGTHS)[number]>(6);
  const [password, setPassword] = useState(false);
  const [code, setCode] = useState("");
  const [repeat, setRepeat] = useState("");
  const [biometric, setBiometric] = useState(false);
  const strength = checkDeviceCode(code);
  return <div className="mt-5 space-y-3">
    <p className="text-sm font-medium">Set your device code</p>
    <div className="grid grid-cols-3 gap-2" aria-label="Code length">
      {DEVICE_CODE_LENGTHS.map((n) => <Button key={n} variant={length === n ? "default" : "outline"} onClick={() => { setPassword(false); setLength(n); setCode(""); setRepeat(""); }} aria-pressed={length === n}>{n} digits</Button>)}
    </div>
    <Button variant="outline" aria-pressed={password} onClick={() => { setPassword(!password); setCode(""); setRepeat(""); }}>{password ? "Use a number code" : "Use an alphanumeric passphrase"}</Button>
    <input type="password" inputMode={password ? "text" : "numeric"} autoComplete="new-password" className="field tnum" aria-label="New device code" placeholder={password ? "At least 12 characters, letters and numbers" : `${length}-digit code`} maxLength={password ? 128 : length} value={code} onChange={(e) => setCode(password ? e.target.value : e.target.value.replace(/\D/g, ""))} />
    {code && <div aria-live="polite"><div className="flex gap-1">{[1, 2, 3].map((i) => <span key={i} className={`h-1 flex-1 rounded-full ${i <= strength.score ? strength.ok ? "bg-primary" : "bg-destructive" : "bg-muted"}`} />)}</div><p className={`mt-1 text-xs ${strength.ok ? "text-muted-foreground" : "text-destructive"}`}>{strength.reason ?? strength.label}</p></div>}
    <input type="password" inputMode={password ? "text" : "numeric"} autoComplete="new-password" className="field tnum" aria-label="Repeat device code" placeholder="Repeat code" maxLength={password ? 128 : length} value={repeat} onChange={(e) => setRepeat(password ? e.target.value : e.target.value.replace(/\D/g, ""))} />
    {repeat && repeat !== code && <p className="text-xs text-destructive">Codes don’t match.</p>}
    <p className="text-xs text-muted-foreground">Your credential encrypts the key on this device. Choose a unique code or passphrase.</p>
    {!isNativeAndroid() && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={biometric} onChange={(e) => setBiometric(e.target.checked)} className="accent-primary" /> Enable biometrics</label>}
    <Button className="w-full" disabled={busy || (!password && code.length !== length) || !strength.ok || code !== repeat} onClick={() => onSubmit(code, biometric)}>{busy ? "Securing wallet…" : cta}</Button>
  </div>;
}
import { apiBase } from "@/lib/api-base";
import { useState } from "react";
import { Panel, Label, SignButton } from "@/components/aurion";
import { createAndMintNft, createFungibleToken, signMode } from "@/lib/signer";
import { audit } from "@/lib/guard";
import { confirmNftMedia, uploadNftMedia } from "@/lib/nft-upload.functions";
import { proveNftUpload } from "@/lib/nft-upload-client";
import { parseTypedAccountId } from "@/lib/recipient";
import { Button } from "@/components/ui/button";
import { ImageIcon, Coins } from "lucide-react";

import { HASHSCAN } from "@/lib/hedera";
const META_RE = /^(ipfs:\/\/|https:\/\/)\S+$/;

export function TokenStudio({ accountId }: { accountId: string }) {
  const [tab, setTab] = useState<"nft" | "token">("nft");
  const device = signMode(accountId).kind === "device";
  return (
    <Panel className="vault-create-tool">
      <div className="vault-section-title"><h2>Create an asset</h2></div>
      <div className="vault-segment mb-5" role="tablist" aria-label="Asset creation type">
        {(["nft", "token"] as const).map((t) => (
          <Button variant="ghost" key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t === "nft" ? <ImageIcon size={16} /> : <Coins size={16} />}{t === "nft" ? "Mint NFT" : "Create token"}</Button>
        ))}
      </div>
      {!device ? <p className="text-sm text-muted-foreground">Creating needs a key saved on this device.</p>
        : tab === "nft" ? <MintNft id={accountId} /> : <NewToken id={accountId} />}
    </Panel>
  );
}

function MintNft({ id }: { id: string }) {
  const [existing, setExisting] = useState("");
  const [name, setName] = useState(""); const [symbol, setSymbol] = useState("");
  const [max, setMax] = useState("100"); const [royalty, setRoyalty] = useState("0");
  const [meta, setMeta] = useState("");
  const [desc, setDesc] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [upBusy, setUpBusy] = useState(false);
  const [upErr, setUpErr] = useState("");
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setUpErr(""); setUpBusy(true);
    try {
      if (f.size > 5 * 1024 * 1024) throw new Error("Picture must be under 5 MB.");
      if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type)) throw new Error("Use a PNG, JPG, WEBP or GIF picture.");
      setPendingFile(f);
      setMeta("");
      setPreview(URL.createObjectURL(f));
    } catch (e) { setUpErr((e as Error).message); }
    setUpBusy(false);
  };
  const reuseId = parseTypedAccountId(existing);
  const reuse = !!reuseId;
  const r = Number(royalty), m = Number(max);
  const metaOk = META_RE.test(meta.trim()) && new TextEncoder().encode(meta.trim()).length <= 100;
  const ok = (!!pendingFile || metaOk) && (reuse || (name.trim() && symbol.trim() && Number.isInteger(m) && m > 0 && r >= 0 && r <= 50));
  return (
    <div className="space-y-3">
      <input className="field font-mono" placeholder="Existing collection 0.0.… (optional)" value={existing} onChange={(e) => setExisting(e.target.value)} />
      {!reuse && <>
        <input className="field" maxLength={100} placeholder="Collection name" value={name} onChange={(e) => setName(e.target.value)} />
        <input className="field" maxLength={20} placeholder="Symbol" value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} />
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs text-muted-foreground">Max supply<input className="field tnum" inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value)} /></label>
          <label className="text-xs text-muted-foreground">Royalty %<input className="field tnum" inputMode="decimal" value={royalty} onChange={(e) => setRoyalty(e.target.value)} /></label>
        </div>
      </>}
      <input className="field" maxLength={500} placeholder="Description (optional)" value={desc} onChange={(e) => setDesc(e.target.value)} />
      <label className="btn-ghost flex cursor-pointer items-center justify-center gap-2">
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
        {upBusy ? "Uploading…" : preview ? "Change picture" : "Upload picture"}
      </label>
      {preview && <img src={preview} alt="NFT preview" className="mx-auto max-h-48 rounded-xl" />}
      {upErr && <p className="text-xs text-destructive">{upErr}</p>}
      <input className="field text-xs" placeholder="Or paste a metadata link (ipfs://… or https://…)" value={meta} onChange={(e) => { setMeta(e.target.value); setPreview(null); setPendingFile(null); }} />
      <p className="text-xs text-muted-foreground">Pictures upload when you mint, signed with this wallet. Up to 5 MB. Network fees apply: about $1 to create a collection, $0.02 per mint.</p>
      <SignButton accountId={id} disabled={!ok} verb={reuse ? "Mint NFT" : "Create collection and mint"} run={async (pass) => {
        try {
          let metadata = meta.trim();
          let imageFile: string | undefined;
          if (pendingFile) {
            const buf = new Uint8Array(await pendingFile.arrayBuffer());
            let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
            const origin = apiBase() || (location.hostname === "localhost" || location.hostname.includes("preview") ? "https://orion-hedera.app" : location.origin);
            const proof = await proveNftUpload(id, pass);
            const uploaded = await uploadNftMedia({ data: { image: btoa(bin), type: pendingFile.type, name: name.trim() || pendingFile.name, description: desc.trim(), origin, ...proof } });
            metadata = uploaded.metadata;
            imageFile = uploaded.imageFile;
          }
          const res = await createAndMintNft(id, { name: name.trim(), symbol: symbol.trim(), maxSupply: m, royaltyPct: r, metadata, ...(reuseId ? { tokenId: reuseId } : {}) }, pass);
          if (imageFile) {
            const proof = await proveNftUpload(id, pass);
            await confirmNftMedia({ data: { ...proof, imageFile } }).catch(() => {});
          }
          audit({ action: "nft mint", detail: `${res.tokenId} #${res.serial}`, ok: true });
          return `${res.tokenId}/${res.serial}`;
        } catch (e) { audit({ action: "nft mint", detail: (e as Error).message, ok: false }); throw e; }
      }} done={(ref) => {
        const [t, s] = ref.split("/");
        return <><p className="font-semibold text-success">Minted NFT #{s}</p>
          <a className="mt-1 block text-xs text-signal" target="_blank" rel="noreferrer" href={`${HASHSCAN}/token/${t}`}>Collection {t}</a></>;
      }} />
    </div>
  );
}

function NewToken({ id }: { id: string }) {
  const [name, setName] = useState(""); const [symbol, setSymbol] = useState("");
  const [dec, setDec] = useState("2"); const [supply, setSupply] = useState("1000000");
  const d = Number(dec), s = Number(supply);
  const ok = name.trim() && symbol.trim() && Number.isInteger(d) && d >= 0 && d <= 8 && s > 0 && s * 10 ** d < 9.2e18;
  return (
    <div className="space-y-3">
      <input className="field" maxLength={100} placeholder="Token name" value={name} onChange={(e) => setName(e.target.value)} />
      <input className="field" maxLength={20} placeholder="Symbol" value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} />
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-muted-foreground">Decimals<input className="field tnum" inputMode="numeric" value={dec} onChange={(e) => setDec(e.target.value)} /></label>
        <label className="text-xs text-muted-foreground">Supply<input className="field tnum" inputMode="decimal" value={supply} onChange={(e) => setSupply(e.target.value)} /></label>
      </div>
      <p className="text-xs text-muted-foreground">The full supply goes to this account. Network fee about $1.</p>
      <SignButton accountId={id} disabled={!ok} verb="Create token" run={async (pass) => {
        try {
          const t = await createFungibleToken(id, { name: name.trim(), symbol: symbol.trim(), decimals: d, supply: s }, pass);
          audit({ action: "token create", detail: `${t} ${symbol}`, ok: true });
          return t;
        } catch (e) { audit({ action: "token create", detail: (e as Error).message, ok: false }); throw e; }
      }} done={(t) => <><p className="font-semibold text-success">Token created</p>
        <a className="mt-1 block text-xs text-signal" target="_blank" rel="noreferrer" href={`${HASHSCAN}/token/${t}`}>{t}</a></>} />
    </div>
  );
}

// Address book. Lives only in this browser (localStorage), like the rest of HashBase's wallet data.
import { useEffect, useState } from "react";
import { z } from "zod";
import { parseTypedAccountId } from "./recipient";

export type Contact = { id: string; name: string; account: string; note?: string | undefined };
const KEY = "aurion.contacts";
const EVT = "aurion-contacts";

export function readContacts(): Contact[] {
  if (typeof window === "undefined") return [];
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(saved)) return [];
    // A damaged entry must never stop the pages that list contacts from opening.
    return saved.filter((c): c is Contact => !!c && typeof c.id === "string" && typeof c.name === "string" && typeof c.account === "string" && (c.note === undefined || typeof c.note === "string"));
  } catch { return []; }
}
function write(list: Contact[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
  window.dispatchEvent(new Event(EVT));
}
export function saveContact(c: Omit<Contact, "id"> & { id?: string | undefined }) {
  c = z.object({ id: z.string().uuid().optional(), name: z.string().trim().min(1).max(40), account: z.string().trim(), note: z.string().trim().max(80).optional() }).parse(c);
  const account = parseTypedAccountId(c.account);
  if (!account) throw new Error("Enter a Hedera account ID like 0.0.123 or 0.0.123-abcde.");
  const list = readContacts();
  const id = c.id ?? crypto.randomUUID();
  const next = { id, name: c.name.trim().slice(0, 40), account, note: c.note?.trim().slice(0, 80) || undefined };
  write(list.some((x) => x.id === id) ? list.map((x) => (x.id === id ? next : x)) : [...list, next].sort((a, b) => a.name.localeCompare(b.name)));
}
export function removeContact(id: string) { write(readContacts().filter((c) => c.id !== id)); }
export const contactFor = (account: string) => readContacts().find((c) => c.account === account.trim());

export function useContacts() {
  const [list, setList] = useState<Contact[]>([]);
  useEffect(() => {
    const load = () => setList(readContacts());
    load();
    window.addEventListener(EVT, load); window.addEventListener("storage", load);
    return () => { window.removeEventListener(EVT, load); window.removeEventListener("storage", load); };
  }, []);
  return list;
}

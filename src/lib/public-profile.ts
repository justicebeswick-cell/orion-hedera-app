/** Public, owner-approved information only. No wallet secrets or private credentials belong here. */
export type PublicLink = { label: string; url: string };
export type PublicCompany = {
  name: string;
  summary?: string;
  address?: string;
  jurisdiction?: string;
  registrationNumber?: string;
};
export type PublicProfile = {
  company: PublicCompany | null;
  founder: { name: string; role: string; bio: string } | null;
  supportEmail: string | null;
  privacyEmail: string | null;
  securityEmail: string | null;
  audit: { label: string; url: string } | null;
  repository: PublicLink | null;
  community: PublicLink[];
  listings: PublicLink[];
};

export const POLICY_EFFECTIVE_DATE = "December 3, 2026";

/** Single contact address until a custom-domain mailbox is ready. Change this one value to update every public page. */
export const PUBLIC_CONTACT_EMAIL = "Orion-Labs@Outlook.com";

export const PUBLIC_PROFILE: PublicProfile = {
  company: {
    name: "Orion Digital LLC",
    summary: "Independent studio building self-custody tools for Hedera.",
    jurisdiction: "United States",
  },
  founder: {
    name: "Justice Beswick",
    role: "Founder, Orion Digital LLC",
    bio: "Building Orion so anyone on Hedera can store, stake, swap, and schedule HBAR payments without handing over their keys.",
  },
  supportEmail: PUBLIC_CONTACT_EMAIL,
  privacyEmail: PUBLIC_CONTACT_EMAIL,
  securityEmail: PUBLIC_CONTACT_EMAIL,
  audit: null,
  repository: null,
  community: [],
  listings: [],
};
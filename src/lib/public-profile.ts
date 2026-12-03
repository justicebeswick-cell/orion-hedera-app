/** Public, owner-approved information only. No wallet secrets or private credentials belong here. */
export type PublicLink = { label: string; url: string };
export type PublicCompany = {
  name: string;
  address: string;
  jurisdiction: string;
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

// Absent details stay absent on public pages. Add verified information here when approved by the owner.
// Adding a company does NOT finalize the legal drafts; that requires separate legal review.
export const PUBLIC_PROFILE: PublicProfile = {
  company: null,
  founder: null,
  supportEmail: "Orion-Labs@Outlook.com",
  privacyEmail: "Orion-Labs@Outlook.com",
  securityEmail: "Orion-Labs@Outlook.com",
  audit: null,
  repository: null,
  community: [],
  listings: [],
};
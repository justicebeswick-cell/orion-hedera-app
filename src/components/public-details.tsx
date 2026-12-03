import { PUBLIC_PROFILE } from "@/lib/public-profile";

export function PublicIdentity() {
  const { company, founder } = PUBLIC_PROFILE;
  if (!company && !founder) return null;
  return <div className="space-y-5">
    {founder && <div className="space-y-2">
      <h2 className="font-display text-2xl">{founder.name}</h2>
      <p className="text-sm text-signal">{founder.role}</p>
      <p className="leading-7 text-muted-foreground">{founder.bio}</p>
    </div>}
    {company && <div className="space-y-2">
      <h2 className="font-display text-2xl">{company.name}</h2>
      <p className="whitespace-pre-line leading-7 text-muted-foreground">{company.address}</p>
      <p className="text-sm text-muted-foreground">{company.jurisdiction}</p>
      {company.registrationNumber && <p className="text-sm text-muted-foreground">Registration: {company.registrationNumber}</p>}
    </div>}
  </div>;
}

export function PublicContact({ purpose }: { purpose: "support" | "privacy" | "security" }) {
  const email = PUBLIC_PROFILE[`${purpose}Email`] ?? PUBLIC_PROFILE.supportEmail;
  if (!email) return <span>No public {purpose} email address is currently listed.</span>;
  return <a className="break-all text-signal underline underline-offset-4" href={`mailto:${email}`}>{email}</a>;
}

export function VerificationDetails() {
  const { audit, repository } = PUBLIC_PROFILE;
  return <div className="space-y-4 text-sm leading-6 text-muted-foreground">
    <div>
      <p className="font-medium text-foreground">Independent security audit</p>
      {audit ? <a href={audit.url} target="_blank" rel="noopener noreferrer" className="text-signal underline underline-offset-4">{audit.label}</a>
        : <p>No independent security audit report is currently published. Automated checks are not an independent audit.</p>}
    </div>
    {repository && <div>
      <p className="font-medium text-foreground">Public source code</p>
      <a href={repository.url} target="_blank" rel="noopener noreferrer" className="text-signal underline underline-offset-4">{repository.label}</a>
    </div>}
  </div>;
}
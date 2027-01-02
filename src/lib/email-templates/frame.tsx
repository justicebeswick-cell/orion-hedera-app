import type { ReactNode } from 'react'
import { Body, Button, Container, Head, Heading, Hr, Html, Link, Preview, Section, Text } from '@react-email/components'
import { PUBLIC_CONTACT_EMAIL } from '@/lib/public-profile'

const fontFamily = '-apple-system, BlinkMacSystemFont, Segoe UI, Arial, sans-serif'
export const emailText = { color: '#54505f', fontSize: '15px', lineHeight: '24px', margin: '0 0 20px' }

export function EmailFrame({ preview, title, children }: { preview: string; title: string; children: ReactNode }) {
  return <Html lang="en" dir="ltr"><Head /><Preview>{preview}</Preview>
    <Body style={{ backgroundColor: '#ffffff', fontFamily, margin: '0', padding: '28px 12px' }}>
      <Container style={{ maxWidth: '520px', border: '1px solid #e9e4f1', borderTop: '4px solid #955dff', borderRadius: '18px', padding: '32px 28px' }}>
        <Text style={{ color: '#251b36', fontSize: '24px', fontWeight: '600', letterSpacing: '5px', margin: '0 0 6px' }}>ORION</Text>
        <Text style={{ color: '#8a8198', fontSize: '10px', letterSpacing: '2px', margin: '0 0 32px' }}>A HEDERA WALLET</Text>
        <Heading style={{ color: '#21182e', fontSize: '25px', fontWeight: '600', lineHeight: '32px', margin: '0 0 20px' }}>{title}</Heading>
        {children}
        <Hr style={{ borderColor: '#eee9f5', margin: '28px 0 20px' }} />
        <Text style={{ color: '#8a8198', fontSize: '12px', lineHeight: '19px', margin: '0 0 12px' }}>Never share a verification code, device code or recovery words. Email verification does not replace your wallet recovery passphrase.</Text>
        <Link href={`mailto:${PUBLIC_CONTACT_EMAIL}`} style={{ color: '#6a45a1', fontSize: '12px' }}>Orion support</Link>
      </Container>
    </Body>
  </Html>
}

export function EmailAction({ href, children }: { href: string; children: ReactNode }) {
  return <Button href={href} style={{ backgroundColor: '#6f42b5', color: '#ffffff', borderRadius: '10px', padding: '14px 24px', fontSize: '14px', fontWeight: '600', textDecoration: 'none' }}>{children}</Button>
}

export function EmailCode({ token }: { token?: string }) {
  if (!token) return null
  return <Section style={{ backgroundColor: '#f6f2fc', border: '1px solid #e7dcf6', borderRadius: '12px', textAlign: 'center', padding: '16px', margin: '0 0 24px' }}>
    <Text style={{ color: '#7c6b92', fontSize: '11px', letterSpacing: '2px', margin: '0 0 8px' }}>VERIFICATION CODE</Text>
    <Text style={{ color: '#422165', fontFamily: 'Courier New, monospace', fontSize: '30px', fontWeight: '600', letterSpacing: '6px', margin: '0' }}>{token}</Text>
  </Section>
}
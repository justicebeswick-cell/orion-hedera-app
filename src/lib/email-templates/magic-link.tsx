import { Text } from '@react-email/components'
import { EmailFrame, EmailAction, EmailCode, emailText } from './frame'
interface MagicLinkEmailProps { siteName: string; confirmationUrl: string; token?: string }
export function MagicLinkEmail({ siteName, confirmationUrl, token }: MagicLinkEmailProps) {
  return <EmailFrame preview={`Your sign-in code and link for ${siteName}`} title="Welcome back">
    <Text style={emailText}>Continue to {siteName} using the secure link below. If your sign-in screen asks for a code, enter this verification code instead.</Text>
    <EmailCode {...(token ? { token } : {})} />
    <EmailAction href={confirmationUrl}>Continue to Orion</EmailAction>
    <Text style={{ ...emailText, fontSize: '12px', marginTop: '24px' }}>This code and link expire shortly. If you did not request them, ignore this email. Recovering a wallet still requires your recovery passphrase.</Text>
  </EmailFrame>
}
export default MagicLinkEmail

import { Text } from '@react-email/components'
import { EmailFrame, EmailAction, EmailCode, emailText } from './frame'
interface SignupEmailProps { siteName: string; siteUrl: string; recipient: string; confirmationUrl: string; token?: string }
export function SignupEmail({ siteName, recipient, confirmationUrl, token }: SignupEmailProps) {
  return <EmailFrame preview={`Confirm your email for ${siteName}`} title="Confirm your email">
    <Text style={emailText}>Confirm {recipient} to continue with {siteName}. If Orion asks for a code, enter the one below. You can also use the confirmation link.</Text>
    <EmailCode {...(token ? { token } : {})} />
    <EmailAction href={confirmationUrl}>Confirm email</EmailAction>
    <Text style={{ ...emailText, fontSize: '12px', marginTop: '24px' }}>If you did not request this email, you can ignore it. Keep your wallet recovery passphrase safe—Orion cannot reset it.</Text>
  </EmailFrame>
}
export default SignupEmail

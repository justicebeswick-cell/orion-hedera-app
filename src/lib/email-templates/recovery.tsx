import { Text } from '@react-email/components'
import { EmailFrame, EmailAction, emailText } from './frame'
interface RecoveryEmailProps { siteName: string; confirmationUrl: string }
export function RecoveryEmail({ siteName, confirmationUrl }: RecoveryEmailProps) {
  return <EmailFrame preview={`Account recovery for ${siteName}`} title="Continue account recovery">
    <Text style={emailText}>We received an account-recovery request for {siteName}. Use the secure link below to continue.</Text>
    <EmailAction href={confirmationUrl}>Continue recovery</EmailAction>
    <Text style={{ ...emailText, fontSize: '12px', marginTop: '24px' }}>This link does not reset your wallet recovery passphrase or device code. Orion cannot decrypt your wallet backup for you. If you did not request recovery, ignore this email.</Text>
  </EmailFrame>
}
export default RecoveryEmail

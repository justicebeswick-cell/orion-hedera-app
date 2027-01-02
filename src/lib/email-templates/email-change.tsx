import { Text } from '@react-email/components'
import { EmailFrame, EmailAction, emailText } from './frame'
interface EmailChangeEmailProps { siteName: string; oldEmail: string; email: string; newEmail: string; confirmationUrl: string }
export function EmailChangeEmail({ siteName, oldEmail, newEmail, confirmationUrl }: EmailChangeEmailProps) {
  return <EmailFrame preview={`Confirm your email change for ${siteName}`} title="Confirm your new email">
    <Text style={emailText}>You requested to change your {siteName} email from {oldEmail} to {newEmail}. Confirm this change using the link below.</Text>
    <EmailAction href={confirmationUrl}>Confirm email change</EmailAction>
    <Text style={{ ...emailText, fontSize: '12px', marginTop: '24px' }}>If you did not request this change, do not use the link. Review your account access and contact Orion support.</Text>
  </EmailFrame>
}
export default EmailChangeEmail

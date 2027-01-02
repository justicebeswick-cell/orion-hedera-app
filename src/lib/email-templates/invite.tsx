import { Text } from '@react-email/components'
import { EmailFrame, EmailAction, emailText } from './frame'
interface InviteEmailProps { siteName: string; siteUrl: string; confirmationUrl: string }
export function InviteEmail({ siteName, confirmationUrl }: InviteEmailProps) {
  return <EmailFrame preview={`You are invited to ${siteName}`} title="An invitation to Orion">
    <Text style={emailText}>You have been invited to join {siteName}. Use the link below to accept your invitation.</Text>
    <EmailAction href={confirmationUrl}>Accept invitation</EmailAction>
    <Text style={{ ...emailText, fontSize: '12px', marginTop: '24px' }}>If you were not expecting an invitation, you can ignore this email.</Text>
  </EmailFrame>
}
export default InviteEmail

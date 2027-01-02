import { Text } from '@react-email/components'
import { EmailFrame, EmailCode, emailText } from './frame'
interface ReauthenticationEmailProps { token: string }
export function ReauthenticationEmail({ token }: ReauthenticationEmailProps) {
  return <EmailFrame preview="Your Orion verification code" title="Confirm it is you">
    <Text style={emailText}>Enter this code in Orion to confirm the account action you requested.</Text>
    <EmailCode token={token} />
    <Text style={{ ...emailText, fontSize: '12px' }}>This code expires shortly. If you did not request it, you can ignore this email.</Text>
  </EmailFrame>
}
export default ReauthenticationEmail

import LoginPage from '../../components/login-page';
import { emailFlowsAvailable } from '../../lib/transactional-email.mjs';
export const dynamic = 'force-dynamic';
export default function Page() {
  return <LoginPage emailEnabled={process.env.AZURE_AUTH_MODE === 'email'} microsoftEnabled={process.env.AZURE_AUTH_MODE === 'app-service'}
    emailFlows={emailFlowsAvailable()} verificationRequired={process.env.LAS_REQUIRE_VERIFIED_EMAIL === 'true'} />;
}

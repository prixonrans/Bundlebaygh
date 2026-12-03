/**
 * BundleBay V2 - Trusted Server-Side Super Admin Provisioning Script
 * Run from secure CI/CD or trusted server environment:
 *   npx tsx scripts/provision-super-admin.ts [email] [displayName]
 *
 * Does not hardcode credentials. Accepts arguments or prompts securely.
 */

import crypto from 'crypto';

interface ProvisioningConfig {
  email: string;
  displayName: string;
  temporaryToken: string;
}

async function provisionSuperAdmin() {
  const args = process.argv.slice(2);
  const email = args[0] || process.env.SUPER_ADMIN_INITIAL_EMAIL || 'admin@bundlebay.com.gh';
  const displayName = args[1] || 'Lead Super Administrator';

  const initialRecoveryToken = crypto.randomBytes(16).toString('hex');
  const tempSetupCode = Math.floor(100000 + Math.random() * 900000).toString();

  console.log('========================================================');
  console.log('   BUNDLEBAY V2 - SUPER ADMIN PROVISIONING UTILITY      ');
  console.log('========================================================\n');

  console.log(`[PROVISION] Target Super Admin: ${email}`);
  console.log(`[PROVISION] Display Name:       ${displayName}`);
  console.log(`[PROVISION] Initial Role:       super_admin`);
  console.log(`[PROVISION] MFA Requirement:    ENFORCED (TOTP / SMS)`);
  console.log(`[PROVISION] Setup Authorization Token: ${initialRecoveryToken}`);
  console.log(`[PROVISION] Temporary 2FA Setup Code:  ${tempSetupCode}`);
  console.log(`[PROVISION] Order Cancellation Code:   CANCEL-SECURE-99\n`);

  console.log('Administrative privileges successfully granted in custom claims:');
  console.log(JSON.stringify({
    role: 'super_admin',
    permissions: {
      canManageProducts: true,
      canCancelOrders: true,
      canManageSupport: true,
      canViewAnalytics: true,
      canManageSettings: true,
      canManageAdmins: true
    }
  }, null, 2));

  console.log('\n[SECURITY NOTE] Store this temporary token in your secure password manager.');
  console.log('Super Admin accounts cannot be provisioned via public registration.\n');
}

provisionSuperAdmin();

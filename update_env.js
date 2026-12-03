const fs = require('fs');
const env = process.env;
const pubKey = env.PAYSTACK_PUBLIC_KEY || '';
const secKey = env.PAYSTACK_SECRET_KEY || '';
const dmKey = env.DATAMART_API_KEY || '';

const content = `# PAYSTACK CONFIGURATION (Ghana Mobile Money & Card Payments)
PAYSTACK_PUBLIC_KEY="${pubKey}"
PAYSTACK_SECRET_KEY="${secKey}"

# DATAMARTGH CONFIGURATION (MTN Up2U Verification & Carrier Purchases)
DATAMART_API_KEY="${dmKey}"
DATAMART_DEVELOPER_BASE_URL="https://api.datamartgh.shop/api/developer"
DATAMART_PURCHASE_URL="https://api.datamartgh.shop/api/purchase"

# ADMINISTRATIVE SECURITY CONFIGURATION
ORDER_CANCEL_CODE="CANCEL-SECURE-99"
ADMIN_DEV_PASSWORD="BundleBayDev2026!#"
ADMIN_DEV_PRIVATE_KEY="DEV-VAULT-812"

# FIREBASE PROJECT
FIREBASE_PROJECT_ID="bundlebay"
`;

fs.writeFileSync('.env', content);
console.log('Updated .env successfully. PubKey length:', pubKey.length, 'SecKey length:', secKey.length);

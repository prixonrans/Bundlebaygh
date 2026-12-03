# BundleBay Control Centre (Standalone Admin Portal)

This standalone application directory (`admin-portal/`) is the dedicated administrative portal for **BundleBay Ghana**, designed to deploy independently from the public storefront while sharing:
- **Firebase Project**: `bundlebay` (`ai-studio-here-00315748-f508-42b0-96e9-80bf166db13e`)
- **Shared API Backend**: Configured via `VITE_API_BASE_URL` (defaults to `/` proxy to `http://localhost:3000` in development)

## Running Locally in Standalone Mode

1. Ensure the main BundleBay backend server is running on port `3000`:
   `npm run dev` (from project root)
2. Inside `admin-portal/`, install dependencies and launch on port `4000`:
   ```bash
   cd admin-portal
   npm install
   npm run dev
   ```
3. Build for separate static/CDN hosting:
   ```bash
   VITE_API_BASE_URL=https://your-bundlebay-backend-url.com npm run build
   ```

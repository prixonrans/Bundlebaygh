import { auth } from './firebase';

export async function getCustomerAuthHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(extra || {})
  };

  try {
    if (auth.currentUser) {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) {
        headers['Authorization'] = `Bearer ${idToken}`;
      }
    }
  } catch {
    // Fallback gracefully if token refresh fails transiently
  }

  return headers;
}

export async function getAdminAuthHeaders(adminEmail?: string, adminRole?: string): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };

  const storedToken = typeof window !== 'undefined' ? localStorage.getItem('bundlebay_admin_token') : null;
  if (storedToken) {
    headers['x-admin-token'] = storedToken;
  }

  if (adminEmail) {
    headers['x-admin-email'] = adminEmail;
  }
  if (adminRole) {
    headers['x-admin-role'] = adminRole;
  }

  try {
    if (auth.currentUser) {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) {
        headers['Authorization'] = `Bearer ${idToken}`;
      }
    }
  } catch {
    // Ignore if signed in via admin access key instead of Firebase Auth
  }

  return headers;
}

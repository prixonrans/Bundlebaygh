import { MobileNetwork } from '../types';
import { getSavedFavoriteNumbers } from './favoriteNumbers';

export interface SavedContact {
  id: string;
  name: string;
  phone: string;
  network: MobileNetwork;
  group: string;
  defaultGb?: number;
  updatedAt: string;
}

export const DEFAULT_CONTACT_GROUPS = ['Family', 'Friends', 'Work', 'Customers'] as const;
const CONTACTS_STORAGE_KEY = 'bundlebay_contacts_v1';
const MIGRATED_FAVS_FLAG = 'bundlebay_contacts_migrated_favs_v1';

export function normalizeGhanaPhone(raw: string): string | null {
  let clean = raw.replace(/[\s\-()]/g, '');
  if (clean.startsWith('+233')) clean = '0' + clean.slice(4);
  else if (clean.startsWith('233')) clean = '0' + clean.slice(3);
  if (/^0[235][0-9]{8}$/.test(clean)) {
    return clean;
  }
  return null;
}

export function detectGhanaNetworkFromPhone(phone: string): MobileNetwork {
  const clean = normalizeGhanaPhone(phone) || phone.replace(/[\s\-()]/g, '');
  const prefix = clean.slice(0, 3);
  if (['020', '050'].includes(prefix)) return 'Telecel';
  if (['026', '027', '056', '057'].includes(prefix)) return 'AT';
  return 'MTN';
}

function persistContacts(contacts: SavedContact[]): SavedContact[] {
  try {
    localStorage.setItem(CONTACTS_STORAGE_KEY, JSON.stringify(contacts));
  } catch {
    // Ignore storage quota errors
  }
  return contacts;
}

export function getSavedContacts(): SavedContact[] {
  try {
    const raw = localStorage.getItem(CONTACTS_STORAGE_KEY);
    let parsed: SavedContact[] = [];
    if (raw) {
      const json = JSON.parse(raw);
      if (Array.isArray(json)) {
        parsed = json
          .filter(
            (c) =>
              c &&
              typeof c.phone === 'string' &&
              /^0[235][0-9]{8}$/.test(c.phone) &&
              typeof c.name === 'string'
          )
          .map((c) => ({
            id: String(c.id || `c_${c.phone}`),
            name: String(c.name).trim() || c.phone,
            phone: c.phone,
            network:
              c.network === 'MTN' || c.network === 'Telecel' || c.network === 'AT'
                ? c.network
                : detectGhanaNetworkFromPhone(c.phone),
            group: String(c.group || 'Family').trim() || 'Family',
            defaultGb:
              typeof c.defaultGb === 'number' && Number.isFinite(c.defaultGb) && c.defaultGb > 0
                ? c.defaultGb
                : undefined,
            updatedAt: String(c.updatedAt || new Date().toISOString())
          }));
      }
    }

    // One-time seamless seed from legacy favorite numbers if contacts book is empty
    if (parsed.length === 0 && !localStorage.getItem(MIGRATED_FAVS_FLAG)) {
      const favs = getSavedFavoriteNumbers();
      localStorage.setItem(MIGRATED_FAVS_FLAG, '1');
      if (favs.length > 0) {
        const migrated: SavedContact[] = favs.map((f, idx) => ({
          id: `c_fav_${idx}_${f.phone}`,
          name: f.label?.trim() || `Saved Recipient ${idx + 1}`,
          phone: f.phone,
          network:
            f.network === 'MTN' || f.network === 'Telecel' || f.network === 'AT'
              ? f.network
              : detectGhanaNetworkFromPhone(f.phone),
          group: 'Family',
          updatedAt: f.savedAt || new Date().toISOString()
        }));
        return persistContacts(migrated);
      }
    }

    return parsed;
  } catch {
    return [];
  }
}

export function upsertSavedContact(input: {
  id?: string;
  name: string;
  phone: string;
  network?: MobileNetwork;
  group?: string;
  defaultGb?: number;
}): { ok: boolean; error?: string; contacts: SavedContact[]; saved?: SavedContact } {
  const normalized = normalizeGhanaPhone(input.phone);
  if (!normalized) {
    return {
      ok: false,
      error: 'Enter a valid 10-digit Ghanaian mobile number (e.g. 024XXXXXXX).',
      contacts: getSavedContacts()
    };
  }

  const trimmedName = input.name.trim();
  if (!trimmedName) {
    return {
      ok: false,
      error: 'Enter a contact name or nickname.',
      contacts: getSavedContacts()
    };
  }

  const existing = getSavedContacts();
  const network: MobileNetwork = input.network || detectGhanaNetworkFromPhone(normalized);
  const group = (input.group || 'Family').trim() || 'Family';
  const defaultGb =
    typeof input.defaultGb === 'number' && Number.isFinite(input.defaultGb) && input.defaultGb > 0
      ? Number(input.defaultGb)
      : undefined;

  const duplicateByPhone = existing.find((c) => c.phone === normalized && c.id !== input.id);
  const targetId = input.id || duplicateByPhone?.id || `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const record: SavedContact = {
    id: targetId,
    name: trimmedName,
    phone: normalized,
    network,
    group,
    defaultGb,
    updatedAt: new Date().toISOString()
  };

  const next = [record, ...existing.filter((c) => c.id !== targetId && c.phone !== normalized)].slice(0, 200);
  persistContacts(next);
  try {
    localStorage.setItem(MIGRATED_FAVS_FLAG, '1');
  } catch {
    // ignore
  }
  return { ok: true, contacts: next, saved: record };
}

export function deleteSavedContact(id: string): SavedContact[] {
  const existing = getSavedContacts();
  const next = existing.filter((c) => c.id !== id);
  return persistContacts(next);
}

export function exportContactsJson(): string {
  return JSON.stringify(getSavedContacts(), null, 2);
}

export function importContactsJson(raw: string): { ok: boolean; importedCount: number; error?: string; contacts: SavedContact[] } {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return { ok: false, importedCount: 0, error: 'Backup file must contain a JSON array of contacts.', contacts: getSavedContacts() };
    }
    let count = 0;
    let current = getSavedContacts();
    for (const item of parsed) {
      if (!item || typeof item.phone !== 'string') continue;
      const res = upsertSavedContact({
        name: String(item.name || item.phone),
        phone: String(item.phone),
        network:
          item.network === 'MTN' || item.network === 'Telecel' || item.network === 'AT'
            ? item.network
            : undefined,
        group: typeof item.group === 'string' ? item.group : 'Family',
        defaultGb: typeof item.defaultGb === 'number' ? item.defaultGb : undefined
      });
      if (res.ok) {
        count += 1;
        current = res.contacts;
      }
    }
    return { ok: true, importedCount: count, contacts: current };
  } catch {
    return { ok: false, importedCount: 0, error: 'Invalid JSON backup format.', contacts: getSavedContacts() };
  }
}

export function formatContactsAsBulkLines(contacts: SavedContact[], overrideGb?: number): string {
  return contacts
    .map((c) => {
      const gb = overrideGb && overrideGb > 0 ? overrideGb : c.defaultGb && c.defaultGb > 0 ? c.defaultGb : 2;
      const carrierCode = c.network === 'Telecel' ? 'TEL' : c.network;
      return `${c.phone} ${carrierCode} ${gb}`;
    })
    .join('\n');
}

export function buildPaymentRequestUrl(
  origin: string,
  params: { bundleId: string; phone: string; from?: string }
): string {
  const qs = new URLSearchParams();
  qs.set('bundle', params.bundleId);
  qs.set('for', params.phone);
  if (params.from && params.from.trim()) {
    qs.set('from', params.from.trim().slice(0, 60));
  }
  return `${origin}/?${qs.toString()}`;
}

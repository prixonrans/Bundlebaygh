import { MobileNetwork } from '../types';

export interface SavedFavoriteNumber {
  phone: string;
  label?: string;
  network?: MobileNetwork | 'Unknown';
  savedAt: string;
}

const STORAGE_KEY = 'bundlebay_favorite_numbers';

export function getSavedFavoriteNumbers(): SavedFavoriteNumber[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.phone === 'string' && /^0[235][0-9]{8}$/.test(item.phone))
      .slice(0, 6);
  } catch {
    return [];
  }
}

export function toggleFavoriteNumber(
  phone: string,
  network?: MobileNetwork | 'Unknown',
  label?: string
): { saved: SavedFavoriteNumber[]; isNowFavorite: boolean } {
  const clean = phone.replace(/[\s\-()]/g, '');
  if (!/^0[235][0-9]{8}$/.test(clean)) {
    return { saved: getSavedFavoriteNumbers(), isNowFavorite: false };
  }

  const current = getSavedFavoriteNumbers();
  const exists = current.some((item) => item.phone === clean);
  let next: SavedFavoriteNumber[];
  let isNowFavorite = false;

  if (exists) {
    next = current.filter((item) => item.phone !== clean);
  } else {
    isNowFavorite = true;
    next = [
      {
        phone: clean,
        network,
        label: label?.trim() || undefined,
        savedAt: new Date().toISOString()
      },
      ...current
    ].slice(0, 6);
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }

  return { saved: next, isNowFavorite };
}

export function isFavoriteNumber(phone: string): boolean {
  const clean = phone.replace(/[\s\-()]/g, '');
  return getSavedFavoriteNumbers().some((item) => item.phone === clean);
}

import { DataBundle, MobileNetwork, MomoLookupResult } from '../types';

export interface ParsedBulkRow {
  rowIndex: number;
  rawText: string;
  phone: string;
  normalizedPhone: string;
  network: MobileNetwork | null;
  inferredNetwork: MobileNetwork | 'Unknown';
  prefixMismatchWarning?: string;
  volumeGb: number | null;
  bundle?: DataBundle;
  priceGhs: number;
  valid: boolean;
  error?: string;
  mtnVerified?: boolean;
  mtnUnverifiedNotice?: boolean;
  mtnReason?: string | null;
  mtnApiStatus?: string;
  momoLookup?: MomoLookupResult;
}

export function normalizeGhanaPhone(rawInput: string): string {
  let clean = rawInput.replace(/[\s\-()]/g, '');
  if (clean.startsWith('+233')) {
    clean = '0' + clean.slice(4);
  } else if (clean.startsWith('233')) {
    clean = '0' + clean.slice(3);
  }
  return clean;
}

export function detectGhanaNetworkFromPhone(cleanPhone: string): MobileNetwork | 'Unknown' {
  if (!/^0[235]\d{8}$/.test(cleanPhone)) return 'Unknown';
  const prefix = cleanPhone.slice(0, 3);
  if (['024', '025', '053', '054', '055', '059'].includes(prefix)) return 'MTN';
  if (['020', '050'].includes(prefix)) return 'Telecel';
  if (['026', '056', '027', '057'].includes(prefix)) return 'AT';
  return 'Unknown';
}

export function parseNetworkAlias(token: string): MobileNetwork | null {
  const norm = token.trim().toUpperCase().replace(/[^A-Z_]/g, '');
  if (!norm) return null;
  if (['MTN', 'YELLO', 'MTNGH', 'MTNGHANA'].includes(norm)) return 'MTN';
  if (['TEL', 'TELECEL', 'VOD', 'VODAFONE', 'TELGH', 'TELECELGH'].includes(norm)) return 'Telecel';
  if (['AT', 'AIRTELTIGO', 'TIGO', 'AIRTEL', 'ATPREMIUM', 'AT_PREMIUM', 'ATGH'].includes(norm)) return 'AT';
  return null;
}

export function splitBulkInputSegments(rawInput: string): string[] {
  return rawInput
    .split(/[\n,;]+/)
    .map(s => s.trim())
    .filter(Boolean);
}

export function parseBulkOrderInput(
  rawInput: string,
  products: DataBundle[],
  networkStatus?: { mtnEnabled: boolean; telecelEnabled: boolean; atEnabled: boolean }
): ParsedBulkRow[] {
  const segments = splitBulkInputSegments(rawInput);
  const seenPhones = new Set<string>();

  return segments.map((rawText, idx) => {
    // Collapse spaced/hyphenated Ghanaian numbers (e.g. "059 123 4567" or "+233 59 123 4567") before token splitting
    const collapsedSegment = rawText
      .replace(/\|/g, ' ')
      .replace(/(?:\+?233[\s-]*|0)[235]\d(?:[\s-]*\d){7}(?!\d)/g, m => m.replace(/[\s-]/g, ''));

    const tokens = collapsedSegment
      .split(/\s+/)
      .map(t => t.trim())
      .filter(Boolean);

    let phoneRaw = '';
    let normalizedPhone = '';
    let explicitNetwork: MobileNetwork | null = null;
    let volumeGb: number | null = null;

    for (const token of tokens) {
      // 1. Check network token
      const net = parseNetworkAlias(token);
      if (net && !explicitNetwork) {
        explicitNetwork = net;
        continue;
      }

      // 2. Check phone number token (10 digits starting with 0, or 233/+233 + 9 digits)
      const digitsOnly = token.replace(/[\s\-()]/g, '');
      if (/^(?:\+?233|0)[235]\d{8}$/.test(digitsOnly) && !phoneRaw) {
        phoneRaw = token;
        normalizedPhone = normalizeGhanaPhone(digitsOnly);
        continue;
      }

      // 3. Check if token contains a partial/malformed phone number (>= 8 digits)
      const strippedDigits = token.replace(/\D/g, '');
      if (strippedDigits.length >= 8 && !phoneRaw) {
        phoneRaw = token;
        normalizedPhone = normalizeGhanaPhone(digitsOnly);
        continue;
      }

      // 4. Check data volume token (e.g. "2", "15", "20GB", "2gb")
      const volMatch = token.match(/^(\d+(?:\.\d+)?)\s*(?:GB|G)?$/i);
      if (volMatch && volumeGb === null) {
        const parsedVol = Number(volMatch[1]);
        if (Number.isFinite(parsedVol) && parsedVol > 0 && parsedVol <= 1000) {
          volumeGb = parsedVol;
          continue;
        }
      }
    }

    // Also support compact glued tokens like "MTN2GB" or "15GB"
    if (volumeGb === null) {
      for (const token of tokens) {
        const gluedMatch = token.match(/^(MTN|TEL|TELECEL|VOD|AT)?(\d+(?:\.\d+)?)(?:GB|G)?$/i);
        if (gluedMatch) {
          if (gluedMatch[1] && !explicitNetwork) {
            explicitNetwork = parseNetworkAlias(gluedMatch[1]);
          }
          const v = Number(gluedMatch[2]);
          if (Number.isFinite(v) && v > 0 && v <= 1000) {
            volumeGb = v;
            break;
          }
        }
      }
    }

    const isValidPhone = /^0[235]\d{8}$/.test(normalizedPhone);
    const inferredNetwork = isValidPhone ? detectGhanaNetworkFromPhone(normalizedPhone) : 'Unknown';
    const resolvedNetwork: MobileNetwork | null =
      explicitNetwork || (inferredNetwork !== 'Unknown' ? inferredNetwork : null);

    let prefixMismatchWarning: string | undefined;
    if (
      isValidPhone &&
      explicitNetwork &&
      inferredNetwork !== 'Unknown' &&
      explicitNetwork !== inferredNetwork
    ) {
      prefixMismatchWarning = `${normalizedPhone.slice(0, 3)} is usually ${inferredNetwork} (ok if ported to ${explicitNetwork})`;
    }

    if (!phoneRaw || !isValidPhone) {
      return {
        rowIndex: idx + 1,
        rawText,
        phone: phoneRaw || rawText,
        normalizedPhone,
        network: resolvedNetwork,
        inferredNetwork,
        volumeGb,
        priceGhs: 0,
        valid: false,
        error: 'Enter a valid 10-digit Ghana phone number (e.g. 0591234567).'
      };
    }

    if (!resolvedNetwork) {
      return {
        rowIndex: idx + 1,
        rawText,
        phone: phoneRaw,
        normalizedPhone,
        network: null,
        inferredNetwork,
        volumeGb,
        priceGhs: 0,
        valid: false,
        error: 'Specify a network (MTN, TEL, or AT).'
      };
    }

    if (volumeGb === null) {
      return {
        rowIndex: idx + 1,
        rawText,
        phone: phoneRaw,
        normalizedPhone,
        network: resolvedNetwork,
        inferredNetwork,
        prefixMismatchWarning,
        volumeGb: null,
        priceGhs: 0,
        valid: false,
        error: `Specify data size in GB for ${resolvedNetwork} (e.g. 2, 10, 15).`
      };
    }

    // Check network operational switch
    if (networkStatus) {
      if (resolvedNetwork === 'MTN' && !networkStatus.mtnEnabled) {
        return {
          rowIndex: idx + 1,
          rawText,
          phone: phoneRaw,
          normalizedPhone,
          network: resolvedNetwork,
          inferredNetwork,
          prefixMismatchWarning,
          volumeGb,
          priceGhs: 0,
          valid: false,
          error: 'MTN bundles are currently out of stock.'
        };
      }
      if (resolvedNetwork === 'Telecel' && !networkStatus.telecelEnabled) {
        return {
          rowIndex: idx + 1,
          rawText,
          phone: phoneRaw,
          normalizedPhone,
          network: resolvedNetwork,
          inferredNetwork,
          prefixMismatchWarning,
          volumeGb,
          priceGhs: 0,
          valid: false,
          error: 'Telecel bundles are currently out of stock.'
        };
      }
      if (resolvedNetwork === 'AT' && !networkStatus.atEnabled) {
        return {
          rowIndex: idx + 1,
          rawText,
          phone: phoneRaw,
          normalizedPhone,
          network: resolvedNetwork,
          inferredNetwork,
          prefixMismatchWarning,
          volumeGb,
          priceGhs: 0,
          valid: false,
          error: 'AT bundles are currently out of stock.'
        };
      }
    }

    const matchedBundle = products.find(
      p => p.network === resolvedNetwork && p.volumeGb === volumeGb
    );

    if (!matchedBundle) {
      const availableSizes = products
        .filter(p => p.network === resolvedNetwork && p.inStock)
        .map(p => `${p.volumeGb}GB`)
        .slice(0, 6)
        .join(', ');
      return {
        rowIndex: idx + 1,
        rawText,
        phone: phoneRaw,
        normalizedPhone,
        network: resolvedNetwork,
        inferredNetwork,
        prefixMismatchWarning,
        volumeGb,
        priceGhs: 0,
        valid: false,
        error: availableSizes
          ? `${volumeGb}GB is unavailable on ${resolvedNetwork} (Available: ${availableSizes}).`
          : `${volumeGb}GB package not found on ${resolvedNetwork}.`
      };
    }

    if (!matchedBundle.inStock) {
      return {
        rowIndex: idx + 1,
        rawText,
        phone: phoneRaw,
        normalizedPhone,
        network: resolvedNetwork,
        inferredNetwork,
        prefixMismatchWarning,
        volumeGb,
        bundle: matchedBundle,
        priceGhs: matchedBundle.priceGhs,
        valid: false,
        error: `${matchedBundle.name} is currently out of stock.`
      };
    }

    if (seenPhones.has(normalizedPhone)) {
      return {
        rowIndex: idx + 1,
        rawText,
        phone: phoneRaw,
        normalizedPhone,
        network: resolvedNetwork,
        inferredNetwork,
        prefixMismatchWarning,
        volumeGb,
        bundle: matchedBundle,
        priceGhs: matchedBundle.priceGhs,
        valid: false,
        error: 'Duplicate number in batch: Carrier gateway allows only one active order per phone number at a time.'
      };
    }

    seenPhones.add(normalizedPhone);

    return {
      rowIndex: idx + 1,
      rawText,
      phone: phoneRaw,
      normalizedPhone,
      network: resolvedNetwork,
      inferredNetwork,
      prefixMismatchWarning,
      volumeGb,
      bundle: matchedBundle,
      priceGhs: matchedBundle.priceGhs,
      valid: true
    };
  });
}

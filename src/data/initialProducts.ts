import { DataBundle, MobileNetwork } from '../types';

/**
 * BundleBay Initial Verified Telecom Bundle Catalogue
 * ---------------------------------------------------
 * Aligned strictly to DataSika Developer API v2 Data Bundles (27 SKUs across
 * MTN Ghana, Telecel Ghana, and AT / AirtelTigo Ghana).
 * Customer-facing BundleBay retail selling prices (priceGhs) are preserved,
 * while wholesalePriceGhs tracks live DataSika API cost per package for admin
 * margin & profit analytics.
 */
export const INITIAL_PRODUCTS: DataBundle[] = [
  // =========================================================================
  // MTN GHANA — 14 Non-Expiry Flexi Bundles (1 GB – 50 GB)
  // =========================================================================
  {
    id: 'mtn-1gb',
    network: 'MTN',
    bundleCategory: 'data',
    name: 'MTN 1GB Flexi',
    volumeGb: 1,
    priceGhs: 4.40,
    wholesalePriceGhs: 3.90,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'Essential social & messaging data pack for MTN Ghana.',
    providerPlanCode: 'DSK_MTN_1GB',
    datamartPlanCode: 'DSK_MTN_1GB'
  },
  {
    id: 'mtn-2gb',
    network: 'MTN',
    bundleCategory: 'data',
    name: 'MTN 2GB Flexi',
    volumeGb: 2,
    priceGhs: 8.70,
    wholesalePriceGhs: 7.80,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'Reliable everyday browsing, email, and social media bundle.',
    providerPlanCode: 'DSK_MTN_2GB',
    datamartPlanCode: 'DSK_MTN_2GB'
  },
  {
    id: 'mtn-3gb',
    network: 'MTN',
    bundleCategory: 'data',
    name: 'MTN 3GB Flexi',
    volumeGb: 3,
    priceGhs: 13.10,
    wholesalePriceGhs: 11.70,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'Light streaming & web calls without expiry pressure.',
    providerPlanCode: 'DSK_MTN_3GB',
    datamartPlanCode: 'DSK_MTN_3GB'
  },
  {
    id: 'mtn-4gb',
    network: 'MTN',
    bundleCategory: 'data',
    name: 'MTN 4GB Flexi',
    volumeGb: 4,
    priceGhs: 17.60,
    wholesalePriceGhs: 15.60,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'Balanced non-expiry MTN data for work & study.',
    providerPlanCode: 'DSK_MTN_4GB',
    datamartPlanCode: 'DSK_MTN_4GB'
  },
  {
    id: 'mtn-5gb',
    network: 'MTN',
    bundleCategory: 'data',
    name: 'MTN 5GB Flexi',
    volumeGb: 5,
    priceGhs: 21.95,
    wholesalePriceGhs: 19.50,
    validity: 'No Expiry',
    inStock: true,
    isPopular: true,
    description: 'Top-selling non-expiry pack for regular mobile users.',
    providerPlanCode: 'DSK_MTN_5GB',
    datamartPlanCode: 'DSK_MTN_5GB'
  },
  {
    id: 'mtn-6gb',
    network: 'MTN',
    bundleCategory: 'data',
    name: 'MTN 6GB Flexi',
    volumeGb: 6,
    priceGhs: 26.30,
    wholesalePriceGhs: 23.40,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'Weekly streaming, video conferences & cloud backups.',
    providerPlanCode: 'DSK_MTN_6GB',
    datamartPlanCode: 'DSK_MTN_6GB'
  },
  {
    id: 'mtn-8gb',
    network: 'MTN',
    bundleCategory: 'data',
    name: 'MTN 8GB Flexi',
    volumeGb: 8,
    priceGhs: 35.40,
    wholesalePriceGhs: 31.20,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'Generous non-expiry MTN bundle for power smartphone users.',
    providerPlanCode: 'DSK_MTN_8GB',
    datamartPlanCode: 'DSK_MTN_8GB'
  },
  {
    id: 'mtn-10gb',
    network: 'MTN',
    bundleCategory: 'data',
    name: 'MTN 10GB Flexi',
    volumeGb: 10,
    priceGhs: 43.60,
    wholesalePriceGhs: 39.00,
    validity: 'No Expiry',
    inStock: true,
    isPopular: true,
    isBestValue: true,
    description: 'Most popular 10GB Flexi pack with zero rollover worries.',
    providerPlanCode: 'DSK_MTN_10GB',
    datamartPlanCode: 'DSK_MTN_10GB'
  },
  {
    id: 'mtn-15gb',
    network: 'MTN',
    bundleCategory: 'data',
    name: 'MTN 15GB Flexi',
    volumeGb: 15,
    priceGhs: 65.50,
    wholesalePriceGhs: 58.50,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'Remote work & HD video bundle on MTN 4G.',
    providerPlanCode: 'DSK_MTN_15GB',
    datamartPlanCode: 'DSK_MTN_15GB'
  },
  {
    id: 'mtn-20gb',
    network: 'MTN',
    bundleCategory: 'data',
    name: 'MTN 20GB Flexi',
    volumeGb: 20,
    priceGhs: 88.50,
    wholesalePriceGhs: 78.00,
    validity: 'No Expiry',
    inStock: true,
    isPopular: true,
    description: 'Heavy-duty monthly data pack for creators & professionals.',
    providerPlanCode: 'DSK_MTN_20GB',
    datamartPlanCode: 'DSK_MTN_20GB'
  },
  {
    id: 'mtn-25gb',
    network: 'MTN',
    bundleCategory: 'data',
    name: 'MTN 25GB Flexi',
    volumeGb: 25,
    priceGhs: 110.75,
    wholesalePriceGhs: 97.50,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'Business hotspot & multi-device sharing allocation.',
    providerPlanCode: 'DSK_MTN_25GB',
    datamartPlanCode: 'DSK_MTN_25GB'
  },
  {
    id: 'mtn-30gb',
    network: 'MTN',
    bundleCategory: 'data',
    name: 'MTN 30GB Flexi',
    volumeGb: 30,
    priceGhs: 132.00,
    wholesalePriceGhs: 117.00,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'All-month work-from-home fiber alternative for MTN SIMs.',
    providerPlanCode: 'DSK_MTN_30GB',
    datamartPlanCode: 'DSK_MTN_30GB'
  },
  {
    id: 'mtn-40gb',
    network: 'MTN',
    bundleCategory: 'data',
    name: 'MTN 40GB Flexi',
    volumeGb: 40,
    priceGhs: 175.00,
    wholesalePriceGhs: 156.00,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'High-capacity MTN Flexi package for offices and teams.',
    providerPlanCode: 'DSK_MTN_40GB',
    datamartPlanCode: 'DSK_MTN_40GB'
  },
  {
    id: 'mtn-50gb',
    network: 'MTN',
    bundleCategory: 'data',
    name: 'MTN 50GB Flexi',
    volumeGb: 50,
    priceGhs: 220.00,
    wholesalePriceGhs: 195.00,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'Flagship MTN 50GB Flexi non-expiry powerhouse bundle.',
    providerPlanCode: 'DSK_MTN_50GB',
    datamartPlanCode: 'DSK_MTN_50GB'
  },

  // =========================================================================
  // TELECEL GHANA — 6 Non-Expiry High-Speed Bundles (10 GB – 50 GB)
  // =========================================================================
  {
    id: 'telecel-10gb',
    network: 'Telecel',
    bundleCategory: 'data',
    name: 'Telecel 10GB Non-Expiry',
    volumeGb: 10,
    priceGhs: 40.00,
    wholesalePriceGhs: 36.50,
    validity: 'No Expiry',
    inStock: true,
    isPopular: true,
    description: 'Telecel Fast Lane high-speed 10GB non-expiry package.',
    providerPlanCode: 'DSK_TEL_10GB',
    datamartPlanCode: 'DSK_TEL_10GB'
  },
  {
    id: 'telecel-15gb',
    network: 'Telecel',
    bundleCategory: 'data',
    name: 'Telecel 15GB Non-Expiry',
    volumeGb: 15,
    priceGhs: 60.00,
    wholesalePriceGhs: 55.00,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'Smooth HD streaming & remote desktop Telecel non-expiry pack.',
    providerPlanCode: 'DSK_TEL_15GB',
    datamartPlanCode: 'DSK_TEL_15GB'
  },
  {
    id: 'telecel-20gb',
    network: 'Telecel',
    bundleCategory: 'data',
    name: 'Telecel 20GB Non-Expiry',
    volumeGb: 20,
    priceGhs: 80.00,
    wholesalePriceGhs: 72.50,
    validity: 'No Expiry',
    inStock: true,
    isPopular: true,
    isBestValue: true,
    description: 'Best-selling 20GB Telecel package at GH₵ 4.00/GB.',
    providerPlanCode: 'DSK_TEL_20GB',
    datamartPlanCode: 'DSK_TEL_20GB'
  },
  {
    id: 'telecel-30gb',
    network: 'Telecel',
    bundleCategory: 'data',
    name: 'Telecel 30GB Non-Expiry',
    volumeGb: 30,
    priceGhs: 120.00,
    wholesalePriceGhs: 108.00,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'Telecel Fast Lane 30GB non-expiry data powerhouse.',
    providerPlanCode: 'DSK_TEL_30GB',
    datamartPlanCode: 'DSK_TEL_30GB'
  },
  {
    id: 'telecel-40gb',
    network: 'Telecel',
    bundleCategory: 'data',
    name: 'Telecel 40GB Non-Expiry',
    volumeGb: 40,
    priceGhs: 160.00,
    wholesalePriceGhs: 143.50,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'Heavy-duty Telecel 40GB non-expiry pack for studios & SMEs.',
    providerPlanCode: 'DSK_TEL_40GB',
    datamartPlanCode: 'DSK_TEL_40GB'
  },
  {
    id: 'telecel-50gb',
    network: 'Telecel',
    bundleCategory: 'data',
    name: 'Telecel 50GB Non-Expiry',
    volumeGb: 50,
    priceGhs: 200.00,
    wholesalePriceGhs: 178.00,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'Flagship 50GB Telecel Fast Lane non-expiry allocation.',
    providerPlanCode: 'DSK_TEL_50GB',
    datamartPlanCode: 'DSK_TEL_50GB'
  },

  // =========================================================================
  // AT (AIRTELTIGO) GHANA — 7 Big Time Non-Expiry Bundles (1 GB – 50 GB)
  // =========================================================================
  {
    id: 'at-1gb',
    network: 'AT',
    bundleCategory: 'data',
    name: 'AT 1GB Big Time',
    volumeGb: 1,
    priceGhs: 4.05,
    wholesalePriceGhs: 3.80,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'Fast non-expiry AT Big Time starter data pack.',
    providerPlanCode: 'DSK_AT_1GB',
    datamartPlanCode: 'DSK_AT_1GB'
  },
  {
    id: 'at-2gb',
    network: 'AT',
    bundleCategory: 'data',
    name: 'AT 2GB Big Time',
    volumeGb: 2,
    priceGhs: 8.10,
    wholesalePriceGhs: 7.80,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'AT Big Time 2GB everyday non-expiry bundle.',
    providerPlanCode: 'DSK_AT_2GB',
    datamartPlanCode: 'DSK_AT_2GB'
  },
  {
    id: 'at-5gb',
    network: 'AT',
    bundleCategory: 'data',
    name: 'AT 5GB Big Time',
    volumeGb: 5,
    priceGhs: 20.30,
    wholesalePriceGhs: 19.30,
    validity: 'No Expiry',
    inStock: true,
    isPopular: true,
    isBestValue: true,
    description: 'Most popular non-expiry AT Big Time mid-tier allocation.',
    providerPlanCode: 'DSK_AT_5GB',
    datamartPlanCode: 'DSK_AT_5GB'
  },
  {
    id: 'at-10gb',
    network: 'AT',
    bundleCategory: 'data',
    name: 'AT 10GB Big Time',
    volumeGb: 10,
    priceGhs: 40.40,
    wholesalePriceGhs: 37.50,
    validity: 'No Expiry',
    inStock: true,
    isPopular: true,
    description: 'Direct non-expiry 10GB AT Big Time monthly allocation.',
    providerPlanCode: 'DSK_AT_10GB',
    datamartPlanCode: 'DSK_AT_10GB'
  },
  {
    id: 'at-20gb',
    network: 'AT',
    bundleCategory: 'data',
    name: 'AT 20GB Big Time',
    volumeGb: 20,
    priceGhs: 81.45,
    wholesalePriceGhs: 75.00,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'Double-capacity AT Big Time pack with no expiry date.',
    providerPlanCode: 'DSK_AT_20GB',
    datamartPlanCode: 'DSK_AT_20GB'
  },
  {
    id: 'at-30gb',
    network: 'AT',
    bundleCategory: 'data',
    name: 'AT 30GB Big Time',
    volumeGb: 30,
    priceGhs: 119.90,
    wholesalePriceGhs: 111.50,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'High-speed AT 30GB bundle for laptops and routers.',
    providerPlanCode: 'DSK_AT_30GB',
    datamartPlanCode: 'DSK_AT_30GB'
  },
  {
    id: 'at-50gb',
    network: 'AT',
    bundleCategory: 'data',
    name: 'AT 50GB Big Time',
    volumeGb: 50,
    priceGhs: 201.50,
    wholesalePriceGhs: 184.50,
    validity: 'No Expiry',
    inStock: true,
    isPopular: false,
    description: 'Maximum 50GB AT Big Time non-expiry office allocation.',
    providerPlanCode: 'DSK_AT_50GB',
    datamartPlanCode: 'DSK_AT_50GB'
  }
];

export const CANONICAL_SUPPORTED_BUNDLE_IDS = new Set(INITIAL_PRODUCTS.map(p => p.id));

export const CANONICAL_SUPPORTED_KEYS = new Set(
  INITIAL_PRODUCTS.map(p => `${p.network}:${p.volumeGb}`)
);

export function getCanonicalInitialProduct(network: MobileNetwork, volumeGb: number): DataBundle | undefined {
  return INITIAL_PRODUCTS.find(p => p.network === network && p.volumeGb === volumeGb);
}

/**
 * Compatibility Re-Export Adapter -> DataSika Developer API v2
 * Keeps existing internal symbol imports unified cleanly on DataSika v2.
 */
export {
  type DataSikaVerifyResult as DataMartVerifyResult,
  type DataSikaVerifyResponse as DataMartVerifyResponse,
  type DataSikaPurchaseParams as DataMartPurchaseParams,
  type DataSikaPurchaseResponse as DataMartPurchaseResponse,
  type DataSikaOrderStatusResponse as DataMartOrderStatusResponse,
  type DataSikaCatalogItem,
  registerVerifiedNumberPersistHook,
  seedVerifiedNumbersStore,
  isNumberCachedVerified,
  getVerifiedCacheEntry,
  markNumberVerifiedFromOrder,
  sanitizeGatewayText,
  isDataSikaConfigured,
  getDataSikaBaseUrl,
  normalizeToBundleBayNetwork,
  normalizeGhanaNumberForGateway,
  fetchDataSikaCatalog,
  resolveDataSikaProductId,
  fetchDataSikaWallet,
  verifyMtnNumbersBulk,
  executeDataSikaPurchase as executeDataMartPurchase,
  trackDataSikaOrderStatus as trackDataMartOrderStatus
} from './datasika';

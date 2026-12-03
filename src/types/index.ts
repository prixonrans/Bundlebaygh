/**
 * BundleBay V2 Type Definitions
 * Complete Ghanaian Mobile Data Marketplace & Multi-Admin Control Centre
 */

export type MobileNetwork = 'MTN' | 'Telecel' | 'AT';

export type OrderLifecycleStatus =
  | 'awaiting_payment'
  | 'payment_processing'
  | 'payment_verified'
  | 'fulfillment_pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'refunded'
  | 'manual_review';

export interface DataBundle {
  id: string;
  network: MobileNetwork;
  name: string;
  volumeGb: number;
  priceGhs: number;
  validity: string;
  description: string;
  isPopular?: boolean;
  isBestValue?: boolean;
  inStock: boolean;
  datamartPlanCode: string;
  bundleCategory?: 'data' | 'mashup';
  comboCost?: number;
  mb?: number;
  onnetMins?: number;
  offnetMins?: number;
  smsCount?: number;
  validityDays?: number;
}

export interface OrderRecord {
  id: string; // Format: BB-XXXX-XXXX-XXX (and legacy BB-XXXX-XXXX)
  userId?: string;
  userEmail?: string;
  network: MobileNetwork;
  bundleId: string;
  bundleName: string;
  bundleSize: string;
  recipientPhone: string;
  normalizedNumber?: string;
  priceGhs: number;
  originalPriceGhs?: number;
  promoCode?: string;
  discountGhs?: number;
  paymentStatus: 'unpaid' | 'verified' | 'failed' | 'refunded';
  fulfillmentStatus: 'pending' | 'processing' | 'delivered' | 'failed' | 'manual_review';
  lifecycleStatus: OrderLifecycleStatus;
  paymentReference: string;
  paymentChannel?: string;
  idempotencyKey?: string;
  providerOrderReference?: string;
  providerTransactionRef?: string;
  providerAltReferences?: string[];
  providerFulfillmentStatus?: string;
  providerEta?: string;
  verificationResult?: DataMartVerificationDetails;
  verificationTimestamp?: string;
  createdAt: string;
  updatedAt: string;
  notes?: string;
  cancellationReason?: string;
  cancelledBy?: string;
  flaggedForReview?: boolean;
  flaggedReason?: string;
  deferredVerification?: DeferredVerificationState;
  hiddenFromCustomer?: boolean;
  bulkBatchId?: string;
  agentId?: string;
  agentSlug?: string;
  agentStoreName?: string;
  agentMarkupGhs?: number;
}

export interface TransactionRecord {
  id: string;
  orderId: string;
  reference: string;
  amountGhs: number;
  currency: 'GHS';
  paymentMethod: string;
  status: 'success' | 'failed' | 'abandoned' | 'refunded';
  verified: boolean;
  paidAt: string;
  customerPhone: string;
  customerEmail: string;
  refundDetails?: {
    refundedAt: string;
    reason: string;
    amount: number;
  };
}

export type UserRole = 'customer' | 'admin' | 'super_admin';

export interface AdminPermissions {
  canViewOrders: boolean;
  canManageOrders: boolean;
  canCancelOrders: boolean;
  canViewCustomers: boolean;
  canManageCustomers: boolean;
  canManageProducts: boolean;
  canViewTransactions: boolean;
  canReviewFailed: boolean;
  canManageSupport: boolean;
  canViewAnalytics: boolean;
  canManageNotifications: boolean;
  canManageSettings: boolean;
  canManageAdmins: boolean;
}

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  role: UserRole;
  isEmailVerified: boolean;
  createdAt: string;
  permissions?: AdminPermissions;
  mfaEnabled?: boolean;
  status?: 'active' | 'suspended';
  suspendedUntil?: string;
  suspensionDuration?: string;
  lastLoginAt?: string;
  walletBalanceGhs?: number;
}

export type WalletTransactionType =
  | 'topup'
  | 'purchase'
  | 'refund'
  | 'voucher_mint'
  | 'voucher_claim'
  | 'admin_credit'
  | 'admin_debit'
  | 'admin_set';

export interface WalletTransactionRecord {
  id: string;
  userId: string;
  userEmail: string;
  type: WalletTransactionType;
  amountGhs: number;
  feeGhs?: number;
  totalPaidGhs?: number;
  balanceBeforeGhs: number;
  balanceAfterGhs: number;
  reference: string;
  orderId?: string;
  note: string;
  adminEmail?: string;
  createdAt: string;
  status: 'pending' | 'completed' | 'failed';
  agentId?: string;
  agentSlug?: string;
  agentStoreName?: string;
}

export interface CustomerRecord {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  status: 'active' | 'suspended';
  suspendedUntil?: string;
  suspensionDuration?: string;
  createdAt: string;
  orderCount: number;
  totalSpentGhs: number;
  walletBalanceGhs?: number;
  walletUpdatedAt?: string;
  totalToppedUpGhs?: number;
  walletTransactionsCount?: number;
  lastOrderDate?: string;
  suspensionReason?: string;
  registeredAgentId?: string;
  registeredAgentSlug?: string;
  registeredAgentName?: string;
}

export interface AdminAuditLog {
  id: string;
  timestamp: string;
  adminEmail: string;
  adminRole: UserRole;
  action: string;
  targetRecord?: string;
  reason?: string;
  details: Record<string, unknown>;
  beforeState?: Record<string, unknown>;
  afterState?: Record<string, unknown>;
}

export interface AdminInvitation {
  id: string;
  email: string;
  role: 'admin' | 'super_admin';
  permissions: AdminPermissions;
  invitedBy: string;
  createdAt: string;
  expiresAt: string;
  status: 'pending' | 'accepted' | 'revoked';
  inviteCode: string;
  token: string;
}

export interface NetworkSpeedNotice {
  network: MobileNetwork;
  headline: string;
  subtext: string;
  speedEta: string;
  enabled: boolean;
}

export interface PublicPromoSummary {
  id: string;
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderGhs?: number;
  description?: string;
  expiresAt?: string;
}

export interface FounderMilestone {
  phase: string;
  title: string;
  description: string;
}

export interface FounderContentConfig {
  founderName: string;
  alias: string;
  roleTitle: string;
  heroHeadline: string;
  heroSubheadline: string;
  heroQuote: string;
  aboutBundleBayTitle: string;
  aboutBundleBayBody: string;
  storyTitle: string;
  storyBody1: string;
  storyBody2: string;
  mindsetTitle: string;
  mindsetBody: string;
  missionTitle: string;
  missionBody: string;
  founderNote: string;
  milestones: FounderMilestone[];
  updatedAt?: string;
}

export interface SystemConfiguration {
  mtnEnabled: boolean;
  telecelEnabled: boolean;
  atEnabled: boolean;
  mashupEnabled?: boolean;
  mashupOpen?: boolean;
  whatsappSupportNumber: string;
  backupSupportNumbers: string[];
  maintenanceMode: boolean;
  maintenanceMessage?: string;
  promosVisible?: boolean;
  promoBannerHeadline?: string;
  paystackConfigured: boolean;
  datamartConfigured: boolean;
  geminiConfigured: boolean;
  speedNotices: NetworkSpeedNotice[];
  founderContent?: FounderContentConfig;
}

export interface PromoCodeRecord {
  id: string;
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderGhs?: number;
  maxUses?: number;
  usedCount: number;
  active: boolean;
  description?: string;
  expiresAt?: string;
  createdAt: string;
}

export interface SystemHealthReport {
  status: 'ready' | 'attention_required';
  nodeEnv: string;
  uptimeSeconds: number;
  firebaseProjectId: string;
  dataDirPath: string;
  dataDirWritable: boolean;
  isPersistentCustomDataDir: boolean;
  paystackMode: 'live' | 'test' | 'unconfigured';
  paystackKeyMatch: boolean;
  datamartConfigured: boolean;
  geminiConfigured: boolean;
  sessionSecretConfigured: boolean;
  adminAccessKeyConfigured: boolean;
  webhookUrl: string;
  appUrlConfigured: boolean;
  maintenanceMode: boolean;
  warnings: string[];
  checkedAt: string;
}

export interface DeferredVerificationState {
  status: 'pending' | 'verified' | 'timed_out_placed' | 'ineligible_placed';
  attempts: number;
  startedAt: string;
  lastAttemptAt?: string;
  completedAt?: string;
  maxDeadlineAt?: string;
  lastError?: string;
  placementOutcome?: 'placed_after_verify' | 'placed_for_admin_review' | 'placed_on_gateway' | 'manual_review';
}

export interface DataMartVerificationDetails {
  accepted: boolean;
  normalized: string;
  reason: string | null;
  verifiedAt: string;
  apiStatus: 'success' | 'rejected' | 'unavailable' | 'unconfigured_key' | 'deferred_background';
  gatewayMessage?: string;
  storedVerified?: boolean;
  verificationMs?: number;
}

export interface MomoLookupResult {
  status: 'registered' | 'not_registered' | 'unavailable' | 'unconfigured';
  registeredName: string | null;
  network: MobileNetwork | 'Unknown';
  bankCode?: string;
  message?: string;
  checkedAt: string;
}

export interface NumberVerificationResult {
  valid: boolean;
  formattedNumber: string;
  detectedNetwork: MobileNetwork | 'Unknown';
  matchesSelectedNetwork: boolean;
  error?: string;
  carrierStatus?: 'ACTIVE' | 'INACTIVE' | 'PORTED';
  dataMartVerification?: DataMartVerificationDetails;
  momoLookup?: MomoLookupResult;
  storedVerified?: boolean;
  verificationMs?: number;
}

export interface VerifiedNumberRecord {
  normalizedNumber: string;
  network: MobileNetwork;
  accepted: boolean;
  source: 'live_gateway' | 'order_verified';
  verifiedAt: string;
  expiresAt: string;
  lastUsedAt?: string;
  hitCount?: number;
}

export type AssistantAction =
  | {
      type: 'open_checkout';
      label: string;
      bundleId: string;
      recipientPhone?: string;
      promoCode?: string;
    }
  | {
      type: 'open_bulk_checkout';
      label: string;
      bulkText: string;
      promoCode?: string;
    }
  | {
      type: 'track_order';
      label: string;
      orderId: string;
    }
  | {
      type: 'create_price_alert';
      label: string;
      bundleId: string;
      targetPriceGhs: number;
    }
  | {
      type: 'save_favorite_number';
      label: string;
      phone: string;
      network: MobileNetwork | 'Unknown';
    }
  | {
      type: 'navigate_view';
      label: string;
      view:
        | 'marketplace'
        | 'budget-planner'
        | 'tracking'
        | 'price-alerts'
        | 'support-tickets'
        | 'transactions'
        | 'profile'
        | 'faq'
        | 'about'
        | 'agent-portal';
    }
  | {
      type: 'notify_admin';
      label: string;
      requestId: string;
      status: 'new' | 'acknowledged' | 'resolved';
    }
  | {
      type: 'clear_failed_orders';
      label: string;
      clearedIds?: string[];
    };

export type PriceAlertStatus = 'active' | 'paused' | 'triggered';

export interface PriceAlert {
  id: string;
  userId: string;
  userEmail: string;
  network: MobileNetwork;
  bundleId: string;
  bundleName: string;
  bundleSize: string;
  currentPriceGhs: number;
  targetPriceGhs: number;
  status: PriceAlertStatus;
  createdAt: string;
  updatedAt: string;
  lastCheckedAt: string;
  triggeredAt?: string;
  triggeredPriceGhs?: number;
  lastNotifiedPrice?: number;
  notificationChannelMessage?: string;
}

export type TicketCategory =
  | 'Payment issue'
  | 'Bundle not received'
  | 'Wrong recipient number'
  | 'Number verification'
  | 'Account problem'
  | 'Refund request'
  | 'Other';

export type TicketStatus =
  | 'Open'
  | 'In Progress'
  | 'Awaiting Customer'
  | 'Resolved'
  | 'Closed';

export interface TicketMessage {
  id: string;
  ticketId: string;
  senderRole: 'customer' | 'admin';
  senderName: string;
  senderEmail?: string;
  body: string;
  createdAt: string;
  isInternalNote?: boolean;
}

export interface SupportTicket {
  id: string; // Format: BB-TKT-XXXXXX
  userId: string;
  userEmail: string;
  customerName?: string;
  category: TicketCategory;
  subject: string;
  description: string;
  orderReference?: string;
  status: TicketStatus;
  assignedAdminEmail?: string;
  createdAt: string;
  updatedAt: string;
  messages: TicketMessage[];
  internalNotes?: TicketMessage[];
}

export interface AppNotification {
  id: string;
  userId: string;
  userEmail: string;
  type: 'price_alert' | 'support_ticket' | 'order_update' | 'wallet' | 'system';
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
  linkView?: string;
  referenceId?: string;
}

export interface VerificationLogEntry {
  id: string;
  phone: string;
  normalized: string;
  network: MobileNetwork;
  accepted: boolean;
  apiStatus: string;
  reason?: string;
  checkedAt: string;
  userEmail?: string;
}

export type AdminAiRequestCategory =
  | 'order_issue'
  | 'custom_bulk_quote'
  | 'wallet_billing'
  | 'network_outage'
  | 'feature_request'
  | 'general_escalation';

export type AdminAiRequestPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface AdminAiRequestNotification {
  id: string;
  category: AdminAiRequestCategory;
  priority: AdminAiRequestPriority;
  title: string;
  summary: string;
  customerMessage: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  relatedOrderId?: string;
  agentId?: string;
  agentSlug?: string;
  status: 'new' | 'acknowledged' | 'resolved';
  adminNote?: string;
  adminReply?: string;
  createdAt: string;
  updatedAt: string;
  acknowledgedBy?: string;
  resolvedBy?: string;
}

export interface AgentSite {
  id: string;
  slug: string;
  storeName: string;
  tagline?: string;
  ownerUid?: string;
  ownerEmail: string;
  ownerName: string;
  supportPhone: string;
  supportEmail?: string;
  markupPercent: number;
  markupFixedGhs?: number;
  status: 'active' | 'suspended';
  registeredCustomersCount: number;
  ordersCount: number;
  completedOrdersCount: number;
  totalRevenueGhs: number;
  totalMarkupEarnedGhs: number;
  createdAt: string;
  updatedAt: string;
}

export interface GiftVoucherRecord {
  id: string;
  code: string;
  amountGhs: number;
  currency: 'GHS';
  createdByUid: string;
  createdByEmail: string;
  createdByName?: string;
  issuerType: 'customer' | 'agent' | 'admin';
  agentId?: string;
  agentSlug?: string;
  agentStoreName?: string;
  recipientHint?: string;
  message?: string;
  status: 'active' | 'claimed' | 'revoked' | 'expired';
  claimedByUid?: string;
  claimedByEmail?: string;
  claimedAt?: string;
  expiresAt?: string;
  createdAt: string;
}

export interface AgentCustomerRecord {
  id: string;
  agentId: string;
  agentSlug: string;
  agentStoreName: string;
  uid: string;
  email: string;
  displayName: string;
  phone: string;
  status: 'active' | 'suspended';
  registeredAt: string;
  ordersCount: number;
  totalSpentGhs: number;
  lastOrderAt?: string;
}

export interface PersistedAiChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  time: string;
  actions?: AssistantAction[];
  actionsExecuted?: string[];
  webSources?: Array<{ title: string; uri: string }>;
  orderCard?: {
    id: string;
    status: string;
    network: string;
    bundleName: string;
    recipientPhone: string;
    eta?: string;
  };
  isAiGrounded?: boolean;
}



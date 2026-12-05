export type MobileNetwork = 'MTN' | 'Telecel' | 'AT';
export type BundleCategory = 'data' | 'mashup';

export interface DataBundle {
  id: string;
  network: MobileNetwork;
  bundleCategory?: BundleCategory;
  comboCost?: number;
  mb?: number;
  onnetMins?: number;
  offnetMins?: number;
  smsCount?: number;
  name: string;
  volumeGb: number;
  priceGhs: number;
  wholesalePriceGhs?: number;
  datasikaProductId?: string;
  validity: string;
  validityDays?: number;
  inStock: boolean;
  isPopular?: boolean;
  isBestValue?: boolean;
  description: string;
  providerPlanCode?: string;
  datamartPlanCode?: string;
  isCustom?: boolean;
}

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

export type OrderPaymentStatus = 'pending' | 'unpaid' | 'processing' | 'verified' | 'failed' | 'refunded';
export type OrderFulfillmentStatus = 'pending' | 'processing' | 'delivered' | 'failed' | 'manual_review';
export type PaymentChannel = 'Mobile Money' | 'Card' | 'Paystack' | 'BundleBay Wallet' | 'Admin Purchase Code' | 'Sandbox Simulator' | string;

export interface DeferredVerificationState {
  status: 'pending' | 'verified' | 'timed_out_placed' | 'ineligible_placed';
  startedAt: string;
  attempts: number;
  lastAttemptAt?: string;
  resolvedAt?: string;
  completedAt?: string;
  maxDeadlineAt?: string;
  placementOutcome?: string;
  lastError?: string;
  placedReason?: string;
}

export interface OrderVerificationMetadata {
  accepted: boolean;
  normalized: string;
  verifiedAt: string;
  apiStatus: string;
  reason?: string | null;
  verificationMs?: number;
  storedVerified?: boolean;
  gatewayMessage?: string;
  rateLimited?: boolean;
}

export interface ReferralRecord {
  id: string;
  referrerUid: string;
  referrerCode: string;
  referredUid: string;
  referredEmail?: string;
  referredDisplayName?: string;
  referredPhone?: string;
  status: 'joined' | 'qualified';
  firstOrderId?: string;
  qualifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReferralMaskedFriend {
  id: string;
  displayName: string;
  status: 'joined' | 'qualified';
  createdAt: string;
  qualifiedAt?: string;
}

export interface ReferralSummary {
  referralCode: string;
  shareUrl: string;
  creditsGhs: number;
  cycleProgress: number;
  cycleTarget: number;
  totalQualifiedFriends: number;
  totalInvitedFriends: number;
  totalEarnedGhs: number;
  referredByCode?: string;
  hasPlacedFirstOrder: boolean;
  referrals: ReferralMaskedFriend[];
}

export interface OrderRecord {
  id: string;
  userId?: string;
  userEmail?: string;
  customerName?: string;
  network: MobileNetwork;
  bundleId: string;
  bundleName: string;
  bundleSize: string;
  recipientPhone: string;
  normalizedNumber?: string;
  priceGhs: number;
  supplierCostGhs?: number;
  basePriceGhs?: number;
  agentId?: string;
  agentSlug?: string;
  agentStoreName?: string;
  agentMarkupGhs?: number;
  giftVoucherCode?: string;
  giftVoucherAmountGhs?: number;
  originalPriceGhs?: number;
  discountGhs?: number;
  promoCode?: string;
  referralCreditUsedGhs?: number;
  referralCreditDeducted?: boolean;
  isUnverifiedMtnOrder?: boolean;
  unverifiedMtnReason?: string;
  bulkBatchId?: string;
  paymentReference: string;
  paymentChannel?: PaymentChannel;
  paymentStatus: OrderPaymentStatus;
  fulfillmentStatus: OrderFulfillmentStatus;
  lifecycleStatus: OrderLifecycleStatus;
  providerTransactionRef?: string;
  providerOrderReference?: string;
  providerAltReferences?: string[];
  providerFulfillmentStatus?: string;
  providerEta?: string;
  heldForReview?: boolean;
  supplierRefunded?: boolean;
  correlationId?: string;
  idempotencyKey?: string;
  flaggedForReview?: boolean;
  flaggedReason?: string;
  hiddenFromCustomer?: boolean;
  cancellationReason?: string;
  cancelledBy?: string;
  deferredVerification?: DeferredVerificationState;
  verificationTimestamp?: string;
  verificationMetadata?: OrderVerificationMetadata;
  verificationResult?: OrderVerificationMetadata;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MomoLookupResult {
  success?: boolean;
  phone?: string;
  network: MobileNetwork | 'Unknown';
  registeredName: string | null;
  status: 'registered' | 'not_registered' | 'unavailable' | 'unconfigured';
  bankCode?: string;
  source?: string;
  message?: string;
  note?: string;
  checkedAt?: string;
}

export interface NumberVerificationResult {
  valid: boolean;
  formattedNumber: string;
  detectedNetwork: MobileNetwork | 'Unknown';
  matchesSelectedNetwork: boolean;
  carrierStatus?: string;
  error?: string;
  momoLookup?: MomoLookupResult;
  storedVerified?: boolean;
  verificationMs?: number;
  dataMartVerification?: OrderVerificationMetadata;
}

export interface GiftVoucherRecord {
  id: string;
  code: string;
  amountGhs: number;
  currency?: string;
  status: 'active' | 'claimed' | 'revoked' | 'expired';
  createdAt: string;
  createdBy?: string;
  createdByUid?: string;
  createdByEmail?: string;
  createdByName?: string;
  issuerType?: string;
  sourceOrderId?: string;
  agentId?: string;
  agentSlug?: string;
  agentStoreName?: string;
  recipientHint?: string;
  note?: string;
  message?: string;
  expiresAt?: string;
  claimedAt?: string;
  claimedByUserId?: string;
  claimedByUid?: string;
  claimedByEmail?: string;
  claimedOrderId?: string;
}

export interface SavedFavoriteNumber {
  id: string;
  label: string;
  phone: string;
  network: MobileNetwork;
  momoName?: string;
  savedAt: string;
}

export interface VerifiedNumberRecord {
  normalizedNumber: string;
  network: MobileNetwork;
  accepted: boolean;
  source: 'live_gateway' | 'order_verified' | 'admin';
  verifiedAt: string;
  expiresAt: string;
  lastUsedAt?: string;
  hitCount?: number;
}

export interface AgentSiteRecord {
  id: string;
  slug: string;
  storeName: string;
  tagline?: string;
  heroBadge?: string;
  ownerUid?: string;
  ownerName?: string;
  ownerEmail: string;
  supportPhone?: string;
  supportEmail?: string;
  supportWhatsapp?: string;
  themeColor?: 'ocean' | 'emerald' | 'indigo' | 'amber';
  markupPercent: number;
  markupFixedGhs: number;
  bundlePriceOverrides?: Record<string, number>;
  enabledNetworks?: {
    MTN: boolean;
    Telecel: boolean;
    AT: boolean;
  };
  commissionRatePercent?: number;
  status: 'active' | 'paused' | 'suspended';
  totalOrders?: number;
  ordersCount?: number;
  completedOrdersCount?: number;
  totalRevenueGhs?: number;
  totalMarkupEarnedGhs?: number;
  totalCommissionGhs?: number;
  totalRegisteredCustomers?: number;
  registeredCustomersCount?: number;
  createdAt: string;
  updatedAt: string;
}

export type AgentSite = AgentSiteRecord;

export interface AgentCustomerRecord {
  id: string;
  agentId: string;
  agentSlug: string;
  agentStoreName?: string;
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  status: 'active' | 'suspended';
  orderCount: number;
  ordersCount?: number;
  totalSpentGhs: number;
  registeredAt: string;
  lastOrderAt?: string;
}

export interface BulkOrderLineDraft {
  id: string;
  recipientPhone: string;
  network: MobileNetwork;
  bundleId: string;
  bundleName: string;
  volumeGb: number;
  priceGhs: number;
  valid: boolean;
  error?: string;
  normalizedPhone?: string;
  momoName?: string;
  mtnEligible?: boolean;
  mtnEligibilityStatus?: 'verified' | 'rejected' | 'unavailable' | 'not_applicable';
  mtnEligibilityMessage?: string;
}

export interface SavedPhoneContact {
  id: string;
  name: string;
  phone: string;
  network: MobileNetwork;
  momoName?: string;
  createdAt: string;
}

export interface ContactGroup {
  id: string;
  name: string;
  description?: string;
  defaultBundleId?: string;
  contacts: SavedPhoneContact[];
  createdAt: string;
  updatedAt: string;
}

export interface TransactionRecord {
  id: string;
  orderId: string;
  userEmail?: string;
  customerEmail?: string;
  customerPhone: string;
  amountGhs: number;
  currency?: string;
  reference: string;
  channel?: string;
  paymentMethod?: string;
  status: 'success' | 'pending' | 'failed' | 'refunded';
  verified: boolean;
  paidAt: string;
}

export interface CustomerRecord {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  status: 'active' | 'suspended';
  suspensionReason?: string;
  suspendedUntil?: string;
  suspensionDuration?: string;
  walletBalanceGhs?: number;
  totalToppedUpGhs?: number;
  walletUpdatedAt?: string;
  referralCode?: string;
  referredByUid?: string;
  referredByCode?: string;
  referralCreditsGhs?: number;
  referralQualifiedCount?: number;
  referralCycleProgress?: number;
  referralTotalEarnedGhs?: number;
  registeredAgentId?: string;
  registeredAgentSlug?: string;
  registeredAgentName?: string;
  createdAt: string;
  orderCount: number;
  totalSpentGhs: number;
  lastOrderDate?: string;
}

export type WalletTransactionType =
  | 'topup'
  | 'purchase'
  | 'refund'
  | 'admin_credit'
  | 'admin_debit'
  | 'admin_set'
  | 'voucher_claim'
  | 'voucher_mint';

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
  agentStoreName?: string;
  note: string;
  adminEmail?: string;
  createdAt: string;
  status: 'completed' | 'pending' | 'failed';
}

export interface NotificationRecord {
  id: string;
  userId: string;
  userEmail: string;
  type: 'order_update' | 'wallet' | 'price_alert' | 'support' | 'support_ticket' | 'system';
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
  linkView?: string;
  referenceId?: string;
}

export type AppNotification = NotificationRecord;

export type AdminRole = 'super_admin' | 'admin' | 'customer';

export interface AdminPermissions {
  canViewOrders?: boolean;
  canManageOrders: boolean;
  canCancelOrders: boolean;
  canViewCustomers?: boolean;
  canManageCustomers: boolean;
  canManageProducts: boolean;
  canViewTransactions?: boolean;
  canReviewFailed?: boolean;
  canManageSupport?: boolean;
  canViewAnalytics: boolean;
  canManageNotifications?: boolean;
  canManageSettings: boolean;
  canManageAdmins?: boolean;
  canManageTeam?: boolean;
}

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  phone: string;
  walletBalanceGhs?: number;
  role: AdminRole;
  permissions?: AdminPermissions;
  isEmailVerified?: boolean;
  mfaEnabled?: boolean;
  status: 'active' | 'suspended';
  suspensionReason?: string;
  suspendedUntil?: string;
  lastLoginAt?: string;
  createdAt: string;
}

export interface AdminInvitation {
  id: string;
  token: string;
  inviteCode?: string;
  email: string;
  role: 'super_admin' | 'admin';
  permissions: AdminPermissions;
  invitedBy: string;
  status: 'pending' | 'accepted' | 'expired' | 'revoked';
  expiresAt: string;
  createdAt: string;
  acceptedAt?: string;
}

export interface NetworkSpeedNotice {
  network: MobileNetwork;
  headline: string;
  subtext: string;
  speedEta: string;
  enabled: boolean;
}

export interface FounderMilestone {
  phase: string;
  title: string;
  description: string;
  year?: string;
  detail?: string;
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
  updatedBy?: string;
}

export type FounderContent = FounderContentConfig;

export interface SystemConfiguration {
  mtnEnabled: boolean;
  mashupEnabled?: boolean;
  mashupOpen?: boolean;
  telecelEnabled: boolean;
  atEnabled: boolean;
  maintenanceMode?: boolean;
  maintenanceMessage?: string;
  whatsappSupportNumber: string;
  backupSupportNumbers?: string[];
  whatsappGroupUrl?: string;
  promosVisible?: boolean;
  promoBannerHeadline?: string;
  paystackConfigured: boolean;
  datamartConfigured: boolean;
  datasikaConfigured?: boolean;
  geminiConfigured?: boolean;
  unavailableNetworks?: string[];
  speedNotices: NetworkSpeedNotice[];
  founderContent?: FounderContentConfig;
}

export interface ProviderWalletSnapshot {
  configured: boolean;
  ok: boolean;
  balanceGhs: number;
  currency: string;
  spendCapGhs: number | null;
  spentGhs: number | null;
  capRemainingGhs: number | null;
  spendableBalanceGhs: number;
  asOf?: string;
  error?: string;
}

export interface ProviderCatalogSnapshot {
  configured: boolean;
  ok: boolean;
  available: boolean;
  unavailableNetworks: string[];
  reason?: string | null;
  enabledServices?: string[];
  bundlesCount: number;
  syncedAt?: string;
  error?: string;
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
  createdAt: string;
  expiresAt?: string;
}

export interface PublicPromoSummary {
  id?: string;
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderGhs?: number;
  description?: string;
  expiresAt?: string;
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
  datasikaConfigured?: boolean;
  geminiConfigured: boolean;
  sessionSecretConfigured: boolean;
  adminAccessKeyConfigured: boolean;
  webhookUrl: string;
  appUrlConfigured: boolean;
  maintenanceMode?: boolean;
  providerWallet?: ProviderWalletSnapshot;
  providerCatalog?: ProviderCatalogSnapshot;
  warnings: string[];
  checkedAt: string;
}

export interface AdminAuditLog {
  id: string;
  timestamp: string;
  adminEmail: string;
  role?: AdminRole;
  adminRole?: AdminRole;
  action: string;
  targetRecord?: string;
  beforeState?: any;
  afterState?: any;
  reason?: string;
  details?: any;
  metadata?: any;
}

export interface AnalyticsSummary {
  totalRevenueGhs: number;
  verifiedPaymentRevenueGhs: number;
  deliveredRevenueGhs: number;
  totalSupplierCostGhs?: number;
  estimatedNetProfitGhs?: number;
  verifiedTransactionsCount: number;
  totalOrders: number;
  completedOrders: number;
  pendingOrders: number;
  processingOrders: number;
  reviewOrders: number;
  heldForReviewOrders?: number;
  supplierRefundedOrders?: number;
  failedOrders: number;
  successRate: number;
  networkBreakdown: {
    MTN: number;
    Telecel: number;
    AT: number;
  };
  openTicketsCount?: number;
  totalTicketsCount?: number;
  activeAlertsCount?: number;
  triggeredAlertsCount?: number;
  verificationChecksCount?: number;
  unreadAiRequestsCount?: number;
}

export type AdminAiRequestCategory =
  | 'support'
  | 'order_issue'
  | 'pricing'
  | 'bulk'
  | 'technical'
  | 'general'
  | 'custom_bulk_quote'
  | 'wallet_billing'
  | 'network_outage'
  | 'feature_request'
  | 'general_escalation';

export type AdminAiRequestPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface AdminAiRequestNotification {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: 'new' | 'acknowledged' | 'resolved';
  category: AdminAiRequestCategory;
  priority: AdminAiRequestPriority;
  title: string;
  summary: string;
  customerMessage: string;
  customerEmail?: string;
  customerName?: string;
  customerPhone?: string;
  conversationId?: string;
  urgency?: 'normal' | 'high';
  relatedOrderId?: string;
  agentId?: string;
  agentSlug?: string;
  adminNote?: string;
  adminReply?: string;
  acknowledgedBy?: string;
  resolvedBy?: string;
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
      type: 'save_favorite_number';
      label: string;
      phone: string;
      network: MobileNetwork;
    }
  | {
      type: 'create_price_alert';
      label: string;
      bundleId: string;
      targetPriceGhs: number;
    }
  | {
      type: 'navigate_view';
      label: string;
      view:
        | 'marketplace'
        | 'budget-planner'
        | 'tracking'
        | 'transactions'
        | 'profile'
        | 'about'
        | 'price-alerts'
        | 'support-tickets'
        | 'faq'
        | 'terms'
        | 'privacy'
        | 'refund-policy'
        | 'agent-portal';
    }
  | {
      type: 'notify_admin';
      label: string;
      requestId: string;
      status?: string;
    }
  | {
      type: 'clear_failed_orders';
      label: string;
      clearedIds: string[];
    };

export interface PersistedAiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  time?: string;
  createdAt?: string;
  isAiGrounded?: boolean;
  actions?: AssistantAction[];
  actionsExecuted?: any[];
}

export type TicketCategory =
  | 'Missing Bundle / Non-Delivery'
  | 'Payment Not Reflected'
  | 'Wrong Number Entered'
  | 'Refund Request'
  | 'General Inquiry'
  | 'MTN Number Barring Inquiry'
  | 'Payment issue'
  | 'Bundle not received'
  | 'Wrong recipient number'
  | 'Number verification'
  | 'Account problem'
  | 'Refund request'
  | 'Other';

export type TicketPriority = 'Low' | 'Medium' | 'High' | 'Urgent';
export type TicketStatus = 'Open' | 'In Progress' | 'Awaiting Customer' | 'Resolved' | 'Closed';

export interface TicketMessage {
  id: string;
  ticketId?: string;
  senderRole: 'customer' | 'admin' | 'system';
  senderEmail: string;
  senderName: string;
  body: string;
  createdAt: string;
  isInternalNote?: boolean;
}

export interface SupportTicket {
  id: string;
  orderId?: string;
  orderReference?: string;
  userId?: string;
  userEmail: string;
  userName?: string;
  customerName?: string;
  phone?: string;
  category: TicketCategory;
  priority?: TicketPriority;
  status: TicketStatus;
  subject: string;
  description?: string;
  assignedAdminEmail?: string;
  messages: TicketMessage[];
  internalNotes?: any[];
  createdAt: string;
  updatedAt: string;
}

export interface PriceAlert {
  id: string;
  userId?: string;
  userEmail: string;
  phone?: string;
  bundleId: string;
  bundleSize?: string;
  network: MobileNetwork;
  bundleName: string;
  currentPriceAtCreation?: number;
  currentPriceGhs?: number;
  targetPriceGhs: number;
  status: 'active' | 'triggered' | 'cancelled' | 'paused';
  triggeredAt?: string;
  triggeredPriceGhs?: number;
  lastCheckedAt?: string;
  lastNotifiedPrice?: number;
  notificationChannelMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface VerificationLog {
  id: string;
  phone: string;
  normalized: string;
  network: MobileNetwork;
  accepted: boolean;
  apiStatus: string;
  reason?: string | null;
  userEmail?: string;
  checkedAt: string;
}

export type VerificationLogEntry = VerificationLog;

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  Users,
  Package,
  Receipt,
  Settings,
  AlertTriangle,
  CheckCircle2,
  X,
  Search,
  Filter,
  BarChart3,
  PhoneCall,
  Key,
  Lock,
  RefreshCw,
  PlusCircle,
  ToggleLeft,
  ToggleRight,
  TrendingUp,
  FileText,
  ChevronLeft,
  ChevronRight,
  Download,
  AlertCircle,
  Eye,
  EyeOff,
  Edit2,
  Trash2,
  UserCheck,
  UserX,
  Copy,
  ExternalLink,
  Flag,
  Clock,
  Bot,
  Zap,
  Check,
  LifeBuoy,
  BellRing,
  Send,
  Tag,
  Wrench,
  Server,
  Database,
  Wallet,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  Store,
  Gift,
  BookOpen,
  RotateCcw,
  Save,
  Sun,
  Moon
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme, THEME_OPTIONS } from '../context/ThemeContext';
import { getAdminAuthHeaders } from '../lib/authHeaders';
import {
  OrderRecord,
  TransactionRecord,
  DataBundle,
  AdminAuditLog,
  AdminInvitation,
  CustomerRecord,
  MobileNetwork,
  AdminPermissions,
  UserAccount,
  NetworkSpeedNotice,
  SupportTicket,
  TicketStatus,
  PriceAlert,
  VerificationLogEntry,
  PromoCodeRecord,
  SystemHealthReport,
  WalletTransactionRecord,
  AdminAiRequestNotification,
  AgentSite,
  AgentCustomerRecord,
  GiftVoucherRecord,
  FounderContentConfig,
  DeferredVerificationState,
  ProviderWalletSnapshot,
  ProviderCatalogSnapshot,
  ReferralRecord
} from '../types';
import { AdminAiCopilotPanel } from './AdminAiCopilotPanel';
import { DevAdminModal } from './DevAdminModal';

interface ControlCentreProps {
  onBackToStore: () => void;
}

type AdminTab =
  | 'overview'
  | 'ai_copilot'
  | 'orders'
  | 'customers'
  | 'agent_sites'
  | 'transactions'
  | 'catalogue'
  | 'tickets'
  | 'price_alerts'
  | 'verifications'
  | 'speed_notices'
  | 'team'
  | 'audit'
  | 'settings';

export const ControlCentre: React.FC<ControlCentreProps> = ({ onBackToStore }) => {
  const { theme, setTheme, isDark, toggleDark } = useTheme();
  const {
    user,
    isAuthenticated,
    isAdmin,
    isSuperAdmin,
    hasPermission,
    authenticateAdminViaLink,
    authenticateAdminWithFirebase,
    signInWithGoogle,
    logout
  } = useAuth();

  // Navigation & Layout
  const [currentTab, setCurrentTab] = useState<AdminTab>('overview');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Backend Administrative Web Link / Key State
  const [isAuthenticatingLink, setIsAuthenticatingLink] = useState(false);
  const [linkAuthError, setLinkAuthError] = useState<string | null>(null);
  const [copiedLinkNotice, setCopiedLinkNotice] = useState(false);
  const [accessKeyInput, setAccessKeyInput] = useState('');
  const [devModalOpen, setDevModalOpen] = useState(false);

  // Data State
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [invitations, setInvitations] = useState<AdminInvitation[]>([]);
  const [teamAdmins, setTeamAdmins] = useState<UserAccount[]>([]);
  const [superAdminPurchaseConfig, setSuperAdminPurchaseConfig] = useState<{
    adminPurchaseCodeConfigured: boolean;
    primarySuperAdminEmail: string;
    activeSuperAdminEmails: string[];
    assignedEmails: string[];
  } | null>(null);
  const [newPurchaseEmailInput, setNewPurchaseEmailInput] = useState('');
  const [isUpdatingPurchaseEmails, setIsUpdatingPurchaseEmails] = useState(false);
  const [products, setProducts] = useState<DataBundle[]>([]);
  const [speedNotices, setSpeedNotices] = useState<NetworkSpeedNotice[]>([]);
  const [systemConfig, setSystemConfig] = useState<any>(null);
  const [promoCodes, setPromoCodes] = useState<PromoCodeRecord[]>([]);
  const [systemHealth, setSystemHealth] = useState<SystemHealthReport | null>(null);
  const [providerWallet, setProviderWallet] = useState<ProviderWalletSnapshot | null>(null);
  const [providerCatalog, setProviderCatalog] = useState<ProviderCatalogSnapshot | null>(null);
  const [providerWalletConfigured, setProviderWalletConfigured] = useState(false);
  const [isRefreshingProvider, setIsRefreshingProvider] = useState(false);
  const [isSyncingCatalog, setIsSyncingCatalog] = useState(false);
  const [syncingOrderCarrierId, setSyncingOrderCarrierId] = useState<string | null>(null);
  const [maintenanceMsgInput, setMaintenanceMsgInput] = useState('');
  const [supportNumInput, setSupportNumInput] = useState('');
  const [promoFormCode, setPromoFormCode] = useState('');
  const [promoFormType, setPromoFormType] = useState<'percent' | 'fixed'>('percent');
  const [promoFormValue, setPromoFormValue] = useState('');
  const [promoFormMinOrder, setPromoFormMinOrder] = useState('');
  const [promoFormMaxUses, setPromoFormMaxUses] = useState('');
  const [promoFormDesc, setPromoFormDesc] = useState('');
  const [promoFormExpiresAt, setPromoFormExpiresAt] = useState('');
  const [promoExpireExisting, setPromoExpireExisting] = useState(false);
  const [promoBannerHeadlineInput, setPromoBannerHeadlineInput] = useState('');
  const [editingPromoId, setEditingPromoId] = useState<string | null>(null);
  const [editPromoCode, setEditPromoCode] = useState('');
  const [editPromoType, setEditPromoType] = useState<'percent' | 'fixed'>('percent');
  const [editPromoValue, setEditPromoValue] = useState('');
  const [editPromoMinOrder, setEditPromoMinOrder] = useState('');
  const [editPromoExpiresAt, setEditPromoExpiresAt] = useState('');
  const [editPromoDesc, setEditPromoDesc] = useState('');
  const [settingsFeedback, setSettingsFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [giftVouchersList, setGiftVouchersList] = useState<GiftVoucherRecord[]>([]);
  const [voucherStats, setVoucherStats] = useState<{
    activeCount: number;
    activeValueGhs: number;
    redeemedCount: number;
    redeemedValueGhs: number;
  } | null>(null);
  const [voucherMintAmount, setVoucherMintAmount] = useState('10');
  const [voucherMintAgentSlug, setVoucherMintAgentSlug] = useState('');
  const [voucherMintRecipient, setVoucherMintRecipient] = useState('');
  const [voucherMintNote, setVoucherMintNote] = useState('');
  const [isMintingVoucher, setIsMintingVoucher] = useState(false);
  const [founderForm, setFounderForm] = useState<FounderContentConfig | null>(null);
  const [isSavingFounder, setIsSavingFounder] = useState(false);

  // Date Range Filter for Analytics (Section 4 & 9)
  const [dateRange, setDateRange] = useState<'today' | '7d' | '30d' | 'all'>('all');

  // Sensitive Operation Password Re-Entry Challenge Modal (Section 1)
  const [reAuthModalOpen, setReAuthModalOpen] = useState(false);
  const [reAuthPassword, setReAuthPassword] = useState('');
  const [reAuthError, setReAuthError] = useState<string | null>(null);
  const [pendingSensitiveAction, setPendingSensitiveAction] = useState<(() => Promise<void>) | null>(null);
  const [sensitiveActionDescription, setSensitiveActionDescription] = useState('');

  // Order Intervention Modals
  const [inspectedOrder, setInspectedOrder] = useState<OrderRecord | null>(null);
  const [flaggingOrder, setFlaggingOrder] = useState<OrderRecord | null>(null);
  const [flagReasonInput, setFlagReasonInput] = useState('');
  const [correctingOrder, setCorrectingOrder] = useState<OrderRecord | null>(null);
  const [correctPhoneInput, setCorrectPhoneInput] = useState('');
  const [correctNotesInput, setCorrectNotesInput] = useState('');
  const [correctReasonInput, setCorrectReasonInput] = useState('');
  const [cancellingOrder, setCancellingOrder] = useState<OrderRecord | null>(null);
  const [cancellationCodeInput, setCancellationCodeInput] = useState('');
  const [cancellationReason, setCancellationReason] = useState('');
  const [cancellationError, setCancellationError] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);

  // Customer Management Modals & Wallet Monitoring
  const [inspectedCustomer, setInspectedCustomer] = useState<CustomerRecord | null>(null);
  const [suspendingCustomer, setSuspendingCustomer] = useState<CustomerRecord | null>(null);
  const [suspensionReasonInput, setSuspensionReasonInput] = useState('');
  const [suspensionDuration, setSuspensionDuration] = useState('7_days');
  const [customersSubView, setCustomersSubView] = useState<'directory' | 'wallet_ledger'>('directory');
  const [walletTransactionsList, setWalletTransactionsList] = useState<WalletTransactionRecord[]>([]);
  const [walletSummary, setWalletSummary] = useState<{
    totalCustomerBalancesGhs: number;
    totalTopUpsCreditedGhs: number;
    totalPaystackFeesGhs: number;
    totalWalletSpendGhs: number;
    totalAdminCreditsGhs: number;
    totalAdminDebitsGhs: number;
    topUpFeeRate: number;
  } | null>(null);
  const [walletTypeFilter, setWalletTypeFilter] = useState<string>('ALL');
  const [adjustingWalletCustomer, setAdjustingWalletCustomer] = useState<CustomerRecord | null>(null);
  const [walletAdjustMode, setWalletAdjustMode] = useState<'credit' | 'debit' | 'set'>('credit');
  const [walletAmountInput, setWalletAmountInput] = useState('');
  const [walletReasonInput, setWalletReasonInput] = useState('');
  const [isAdjustingWallet, setIsAdjustingWallet] = useState(false);

  // V4 Tickets, Price Alerts Monitor, Verifications State
  const [tickets, setTickets] = useState<(SupportTicket & { linkedOrder?: OrderRecord | null })[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [ticketStatusFilter, setTicketStatusFilter] = useState<'ALL' | TicketStatus>('ALL');
  const [ticketSearch, setTicketSearch] = useState('');
  const [adminReplyInput, setAdminReplyInput] = useState('');
  const [internalNoteInput, setInternalNoteInput] = useState('');
  const [priceAlertsList, setPriceAlertsList] = useState<PriceAlert[]>([]);
  const [priceMonitorTelemetry, setPriceMonitorTelemetry] = useState<any>(null);
  const [verificationLogs, setVerificationLogs] = useState<VerificationLogEntry[]>([]);
  const [aiRequests, setAiRequests] = useState<AdminAiRequestNotification[]>([]);
  const prevUnreadAiCountRef = useRef<number | null>(null);
  const [deferredQueue, setDeferredQueue] = useState<Array<{
    orderId: string;
    recipientPhone: string;
    bundleName: string;
    network: MobileNetwork;
    priceGhs: number;
    lifecycleStatus: string;
    providerOrderReference?: string;
    flaggedForReview?: boolean;
    flaggedReason?: string;
    deferredVerification?: DeferredVerificationState;
  }>>([]);
  const [busyDeferredOrderId, setBusyDeferredOrderId] = useState<string | null>(null);
  const [adminReferrals, setAdminReferrals] = useState<{
    totalReferrals: number;
    qualifiedReferrals: number;
    pendingReferrals: number;
    totalCreditsIssuedGhs: number;
    activeCreditsHeldGhs: number;
    topReferrers: Array<{
      uid: string;
      displayName: string;
      email: string;
      referralCode: string;
      qualifiedCount: number;
      cycleProgress: number;
      creditsGhs: number;
      totalEarnedGhs: number;
    }>;
    recentReferrals: ReferralRecord[];
  } | null>(null);

  // Agent Sites Tracking & CRUD State
  const [agentSitesList, setAgentSitesList] = useState<AgentSite[]>([]);
  const [agentSitesTotals, setAgentSitesTotals] = useState<{
    totalRegisteredCustomers: number;
    totalAgentRevenueGhs: number;
    totalAgentMarkupGhs: number;
  }>({ totalRegisteredCustomers: 0, totalAgentRevenueGhs: 0, totalAgentMarkupGhs: 0 });
  const [agentSiteSearch, setAgentSiteSearch] = useState('');
  const [newAgentStoreName, setNewAgentStoreName] = useState('');
  const [newAgentSlug, setNewAgentSlug] = useState('');
  const [newAgentOwnerEmail, setNewAgentOwnerEmail] = useState('');
  const [newAgentSupportPhone, setNewAgentSupportPhone] = useState('');
  const [newAgentMarkupPct, setNewAgentMarkupPct] = useState('5');
  const [newAgentMarkupFixed, setNewAgentMarkupFixed] = useState('0');
  const [isSavingAgentSite, setIsSavingAgentSite] = useState(false);
  const [inspectedAgentData, setInspectedAgentData] = useState<{
    site: AgentSite;
    customers: AgentCustomerRecord[];
    orders: OrderRecord[];
  } | null>(null);
  const [editingAgentSite, setEditingAgentSite] = useState<AgentSite | null>(null);
  const [editAgentName, setEditAgentName] = useState('');
  const [editAgentTagline, setEditAgentTagline] = useState('');
  const [editAgentPhone, setEditAgentPhone] = useState('');
  const [editAgentMarkupPct, setEditAgentMarkupPct] = useState('');
  const [editAgentMarkupFixed, setEditAgentMarkupFixed] = useState('');
  const [editAgentStatus, setEditAgentStatus] = useState<'active' | 'suspended'>('active');

  // Product Price Edit Modal
  const [editingProduct, setEditingProduct] = useState<DataBundle | null>(null);
  const [editPriceInput, setEditPriceInput] = useState('');

  // Team Invitation & Permissions Modals
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'super_admin'>('admin');
  const [invitePermissions, setInvitePermissions] = useState<AdminPermissions>({
    canViewOrders: true,
    canManageOrders: true,
    canCancelOrders: false,
    canViewCustomers: true,
    canManageCustomers: false,
    canManageProducts: true,
    canViewTransactions: true,
    canReviewFailed: true,
    canManageSupport: true,
    canViewAnalytics: true,
    canManageNotifications: false,
    canManageSettings: false,
    canManageAdmins: false
  });
  const [newlyCreatedInvite, setNewlyCreatedInvite] = useState<AdminInvitation | null>(null);
  const [editingAdminPermissions, setEditingAdminPermissions] = useState<UserAccount | null>(null);
  const [adminPermissionsState, setAdminPermissionsState] = useState<AdminPermissions | null>(null);

  // Speed Notices Edit State
  const [editingSpeedNotice, setEditingSpeedNotice] = useState<NetworkSpeedNotice | null>(null);
  const [adminToDelete, setAdminToDelete] = useState<UserAccount | null>(null);
  const [adminToast, setAdminToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showAdminToast = (type: 'success' | 'error', message: string) => {
    setAdminToast({ type, message });
    setTimeout(() => {
      setAdminToast(prev => (prev?.message === message ? null : prev));
    }, 4000);
  };

  // Filter States
  const [orderSearch, setOrderSearch] = useState('');
  const [orderNetworkFilter, setOrderNetworkFilter] = useState<'ALL' | MobileNetwork>('ALL');
  const [orderStatusFilter, setOrderStatusFilter] = useState('ALL');
  const [customerSearch, setCustomerSearch] = useState('');
  const [transactionSearch, setTransactionSearch] = useState('');
  const [transactionStatusFilter, setTransactionStatusFilter] = useState('ALL');
  const [auditActionFilter, setAuditActionFilter] = useState('ALL');

  // Single-use Invitation Acceptance Flow (from URL ?invite=xxx)
  const [invitationTokenParam, setInvitationTokenParam] = useState<string | null>(null);
  const [invitationData, setInvitationData] = useState<any>(null);
  const [inviteAcceptName, setInviteAcceptName] = useState('');
  const [inviteAcceptError, setInviteAcceptError] = useState<string | null>(null);
  const [inviteAcceptSuccess, setInviteAcceptSuccess] = useState(false);

  // Check URL query parameters for invitation code
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    let inviteCode = searchParams.get('invite');
    if (!inviteCode && window.location.hash.includes('invite=')) {
      const hashParts = window.location.hash.split('invite=');
      if (hashParts[1]) {
        inviteCode = hashParts[1].split('&')[0];
      }
    }
    if (inviteCode) {
      setInvitationTokenParam(inviteCode);
      verifyInvitationToken(inviteCode);
    }
  }, []);

  const verifyInvitationToken = async (token: string) => {
    try {
      const res = await fetch(`/api/admin/invite/verify/${token}`);
      const data = await res.json();
      if (res.ok && data.valid) {
        setInvitationData(data.invitation);
      } else {
        setInviteAcceptError(data.error || 'Invalid or expired administrator invitation.');
      }
    } catch (err: any) {
      setInviteAcceptError(err.message || 'Error validating invitation link.');
    }
  };

  const handleAcceptInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invitationTokenParam) return;
    setInviteAcceptError(null);

    try {
      const res = await fetch('/api/admin/invite/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: invitationTokenParam,
          name: inviteAcceptName || invitationData?.email.split('@')[0]
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to accept invitation.');

      if (data.adminUser) {
        localStorage.setItem('bundlebay_admin_session', JSON.stringify(data.adminUser));
      }
      if (data.adminToken || data.token) {
        localStorage.setItem('bundlebay_admin_token', data.adminToken || data.token);
      }
      setInviteAcceptSuccess(true);
      setTimeout(() => {
        // Clean URL parameter and reload control centre view
        window.history.replaceState({}, '', '/#control-centre');
        setInvitationTokenParam(null);
        window.location.reload();
      }, 1500);
    } catch (err: any) {
      setInviteAcceptError(err.message);
    }
  };

  // Helper for signed admin headers
  const getAdminHeaders = () => getAdminAuthHeaders(user?.email, user?.role);

  const handleAccessViaLink = async (tokenParam?: string) => {
    const cleanToken = (tokenParam || accessKeyInput).trim();
    if (!cleanToken) {
      setLinkAuthError('Please enter an authorized administrative access key.');
      return;
    }
    setIsAuthenticatingLink(true);
    setLinkAuthError(null);
    try {
      const res = await authenticateAdminViaLink(cleanToken);
      if (res.success && res.user) {
        setAccessKeyInput('');
        fetchAdminData();
      } else {
        setLinkAuthError(res.error || 'Invalid or expired administrative access key.');
      }
    } catch (err: any) {
      setLinkAuthError(err.message || 'Error authenticating with administrative access key.');
    } finally {
      setIsAuthenticatingLink(false);
    }
  };

  const handleGoogleAdminSignIn = async () => {
    setIsAuthenticatingLink(true);
    setLinkAuthError(null);
    try {
      const fbRes = await signInWithGoogle();
      if (!fbRes.success) {
        setLinkAuthError(fbRes.error || 'Google sign-in failed.');
        return;
      }
      const res = await authenticateAdminWithFirebase();
      if (res.success && res.user) {
        fetchAdminData();
      } else {
        setLinkAuthError(res.error || 'Account is not an authorized BundleBay Administrator.');
      }
    } catch (err: any) {
      setLinkAuthError(err.message || 'Failed to verify administrator Google account.');
    } finally {
      setIsAuthenticatingLink(false);
    }
  };

  // Check URL parameters for tokenized administrative access links
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const hash = window.location.hash;
    let linkToken = searchParams.get('token') || searchParams.get('key') || searchParams.get('access_token');

    if (!linkToken && hash.includes('token=')) {
      const match = hash.match(/token=([^&\s]+)/);
      if (match) {
        try {
          linkToken = decodeURIComponent(match[1]);
        } catch {
          linkToken = match[1];
        }
      }
    }

    if (linkToken && (!isAuthenticated || !isAdmin)) {
      handleAccessViaLink(linkToken);
    }
  }, []);

  // Fetch all admin panel data
  const fetchAdminData = async () => {
    setIsLoading(true);
    try {
      const headers = await getAdminAuthHeaders(user?.email, user?.role);

      const [
        ordersRes,
        customersRes,
        txnsRes,
        analyticsRes,
        productsRes,
        teamRes,
        configRes,
        ticketsRes,
        alertsRes,
        verifsRes,
        promosRes,
        healthRes,
        walletRes,
        aiReqRes,
        agentSitesRes,
        vouchersRes,
        deferredRes,
        providerWalletRes,
        referralsRes
      ] = await Promise.all([
        fetch('/api/admin/orders', { headers }),
        fetch('/api/admin/customers', { headers }),
        fetch('/api/admin/transactions', { headers }),
        fetch('/api/admin/analytics', { headers }),
        fetch('/api/products'),
        fetch('/api/admin/team', { headers }),
        fetch('/api/config'),
        fetch('/api/admin/tickets', { headers }),
        fetch('/api/admin/price-alerts', { headers }),
        fetch('/api/admin/verifications', { headers }),
        fetch('/api/admin/promos', { headers }),
        fetch('/api/admin/system-health', { headers }),
        fetch('/api/admin/wallet/transactions', { headers }),
        fetch('/api/admin/ai-requests', { headers }),
        fetch('/api/admin/agent-sites', { headers }),
        fetch('/api/admin/vouchers', { headers }),
        fetch('/api/admin/deferred-verifications', { headers }),
        fetch('/api/admin/provider-wallet', { headers }),
        fetch('/api/admin/referrals', { headers })
      ]);

      if (ordersRes.status === 401 || ordersRes.status === 403 || analyticsRes.status === 401 || analyticsRes.status === 403) {
        await logout();
        setLinkAuthError('Your administrative session expired or requires re-authentication.');
        return;
      }

      if (ordersRes.ok) {
        const d = await ordersRes.json();
        setOrders(d.orders || []);
      }
      if (customersRes.ok) {
        const d = await customersRes.json();
        setCustomers(d.customers || []);
      }
      if (txnsRes.ok) {
        const d = await txnsRes.json();
        setTransactions(d.transactions || []);
      }
      if (analyticsRes.ok) {
        const d = await analyticsRes.json();
        setAnalytics(d);
      }
      if (productsRes.ok) {
        const d = await productsRes.json();
        setProducts(d.products || []);
      }
      if (teamRes.ok) {
        const d = await teamRes.json();
        setTeamAdmins(d.admins || []);
        setInvitations(d.invitations || []);
        setAuditLogs(d.auditLogs || []);
        if (d.superAdminPurchaseConfig) {
          setSuperAdminPurchaseConfig(d.superAdminPurchaseConfig);
        }
      }
      if (configRes.ok) {
        const d = await configRes.json();
        setSystemConfig(d);
        setSpeedNotices(d.speedNotices || []);
        setMaintenanceMsgInput(prev => prev || d.maintenanceMessage || '');
        setSupportNumInput(prev => prev || d.whatsappSupportNumber || '+233598812715');
        setPromoBannerHeadlineInput(prev => prev || d.promoBannerHeadline || '');
        if (d.founderContent) {
          setFounderForm(prev => prev || d.founderContent);
        }
      }
      if (ticketsRes.ok) {
        const d = await ticketsRes.json();
        setTickets(d.tickets || []);
      }
      if (alertsRes.ok) {
        const d = await alertsRes.json();
        setPriceAlertsList(d.alerts || []);
        setPriceMonitorTelemetry(d.monitorTelemetry || null);
      }
      if (verifsRes.ok) {
        const d = await verifsRes.json();
        setVerificationLogs(d.logs || []);
      }
      if (promosRes.ok) {
        const d = await promosRes.json();
        setPromoCodes(d.promos || []);
      }
      if (healthRes.ok) {
        const d = await healthRes.json();
        setSystemHealth(d);
      }
      if (walletRes.ok) {
        const d = await walletRes.json();
        setWalletTransactionsList(d.transactions || []);
        setWalletSummary(d.summary || null);
      }
      if (aiReqRes.ok) {
        const d = await aiReqRes.json();
        const nextReqs: AdminAiRequestNotification[] = d.requests || [];
        setAiRequests(nextReqs);
        prevUnreadAiCountRef.current = nextReqs.filter(r => r.status === 'new').length;
      }
      if (agentSitesRes.ok) {
        const d = await agentSitesRes.json();
        setAgentSitesList(d.sites || []);
        setAgentSitesTotals({
          totalRegisteredCustomers: Number(d.totalRegisteredCustomers || 0),
          totalAgentRevenueGhs: Number(d.totalAgentRevenueGhs || 0),
          totalAgentMarkupGhs: Number(d.totalAgentMarkupGhs || 0)
        });
      }
      if (vouchersRes.ok) {
        const d = await vouchersRes.json();
        setGiftVouchersList(d.vouchers || []);
        setVoucherStats(d.stats || null);
      }
      if (deferredRes.ok) {
        const d = await deferredRes.json();
        setDeferredQueue(Array.isArray(d.queue) ? d.queue : Array.isArray(d.records) ? d.records : []);
      }
      if (providerWalletRes.ok) {
        const d = await providerWalletRes.json();
        setProviderWalletConfigured(Boolean(d.configured));
        if (d.wallet) setProviderWallet(d.wallet);
        if (d.catalog) setProviderCatalog(d.catalog);
      }
      if (referralsRes.ok) {
        const d = await referralsRes.json();
        setAdminReferrals(d);
      }
    } catch (err) {
      console.error('Failed to load admin data', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAdminMintVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsMintingVoucher(true);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/vouchers/mint', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          amountGhs: Number(voucherMintAmount),
          agentSlug: voucherMintAgentSlug || undefined,
          recipientHint: voucherMintRecipient.trim() || undefined,
          note: voucherMintNote.trim() || undefined
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not mint gift voucher.');
      setVoucherMintRecipient('');
      setVoucherMintNote('');
      showAdminToast('success', `Minted Gift Voucher ${data.voucher.code} (GH₵ ${data.voucher.amountGhs.toFixed(2)}).`);
      await fetchAdminData();
    } catch (err: any) {
      showAdminToast('error', err.message || 'Failed to mint gift voucher.');
    } finally {
      setIsMintingVoucher(false);
    }
  };

  const handleAdminRevokeVoucher = async (voucher: GiftVoucherRecord) => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/vouchers/${encodeURIComponent(voucher.id)}/revoke`, {
        method: 'POST',
        headers,
        body: JSON.stringify({})
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not revoke gift voucher.');
      showAdminToast('success', `Revoked voucher ${voucher.code}.`);
      await fetchAdminData();
    } catch (err: any) {
      showAdminToast('error', err.message || 'Failed to revoke voucher.');
    }
  };

  // Agent Sites Admin Handlers
  const handleAdminCreateAgentSite = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingAgentSite(true);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/agent-sites', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          storeName: newAgentStoreName.trim(),
          slug: newAgentSlug.trim() || newAgentStoreName.trim(),
          ownerEmail: newAgentOwnerEmail.trim() || user?.email,
          supportPhone: newAgentSupportPhone.trim(),
          markupPercent: Number(newAgentMarkupPct) || 0,
          markupFixedGhs: Number(newAgentMarkupFixed) || 0
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not create agent storefront.');
      setNewAgentStoreName('');
      setNewAgentSlug('');
      setNewAgentOwnerEmail('');
      setNewAgentSupportPhone('');
      showAdminToast('success', `Created agent site "${data.site.storeName}" (/agent/${data.site.slug}).`);
      await fetchAdminData();
    } catch (err: any) {
      showAdminToast('error', err.message || 'Failed to create agent site.');
    } finally {
      setIsSavingAgentSite(false);
    }
  };

  const handleInspectAgentCustomers = async (siteId: string) => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/agent-sites/${encodeURIComponent(siteId)}/customers`, { headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to load agent customers.');
      setInspectedAgentData({
        site: data.site,
        customers: data.customers || [],
        orders: data.orders || []
      });
    } catch (err: any) {
      showAdminToast('error', err.message || 'Failed to inspect agent customers.');
    }
  };

  const handleSaveEditedAgentSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAgentSite) return;
    setIsSavingAgentSite(true);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/agent-sites/${encodeURIComponent(editingAgentSite.id)}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          storeName: editAgentName.trim(),
          tagline: editAgentTagline.trim(),
          supportPhone: editAgentPhone.trim(),
          markupPercent: Number(editAgentMarkupPct) || 0,
          markupFixedGhs: Number(editAgentMarkupFixed) || 0,
          status: editAgentStatus
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to update agent site.');
      setEditingAgentSite(null);
      showAdminToast('success', `Updated agent site ${data.site.storeName}.`);
      await fetchAdminData();
    } catch (err: any) {
      showAdminToast('error', err.message || 'Failed to save agent site.');
    } finally {
      setIsSavingAgentSite(false);
    }
  };

  const handleToggleAgentSiteStatus = async (site: AgentSite) => {
    const nextStatus = site.status === 'active' ? 'suspended' : 'active';
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/agent-sites/${encodeURIComponent(site.id)}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status: nextStatus })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to update site status.');
      showAdminToast('success', `${site.storeName} is now ${nextStatus}.`);
      await fetchAdminData();
    } catch (err: any) {
      showAdminToast('error', err.message || 'Could not update site status.');
    }
  };

  const handleDeleteAgentSite = async (site: AgentSite) => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/agent-sites/${encodeURIComponent(site.id)}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to delete agent site.');
      showAdminToast('success', `Deleted agent site ${site.storeName}.`);
      await fetchAdminData();
    } catch (err: any) {
      showAdminToast('error', err.message || 'Could not delete agent site.');
    }
  };

  const refreshAiRequests = async () => {
    try {
      const headers = await getAdminAuthHeaders(user?.email, user?.role);
      const res = await fetch('/api/admin/ai-requests', { headers });
      if (!res.ok) return;
      const d = await res.json();
      const nextReqs: AdminAiRequestNotification[] = d.requests || [];
      const nextUnread = nextReqs.filter(r => r.status === 'new').length;
      if (
        prevUnreadAiCountRef.current !== null &&
        nextUnread > prevUnreadAiCountRef.current
      ) {
        showAdminToast(
          'success',
          `New customer request received in AI Copilot & Requests (${nextUnread} unread).`
        );
      }
      prevUnreadAiCountRef.current = nextUnread;
      setAiRequests(nextReqs);
    } catch {
      // ignore background poll errors
    }
  };

  useEffect(() => {
    if (isAdmin) {
      fetchAdminData();
    }
  }, [isAdmin, user]);

  useEffect(() => {
    if (!isAdmin) return;
    const timer = setInterval(() => {
      refreshAiRequests();
    }, 20000);
    return () => clearInterval(timer);
  }, [isAdmin, user]);

  // Request sensitive action with password re-entry challenge
  const requestSensitiveAction = (description: string, action: () => Promise<void>) => {
    setSensitiveActionDescription(description);
    setPendingSensitiveAction(() => action);
    setReAuthPassword('');
    setReAuthError(null);
    setReAuthModalOpen(true);
  };

  const handleVerifyReAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setReAuthError(null);

    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/re-auth', {
        method: 'POST',
        headers,
        body: JSON.stringify({ password: reAuthPassword })
      });
      const data = await res.json();
      if (!res.ok || !data.authorized) {
        throw new Error(data.error || 'Password verification failed.');
      }

      // Password confirmed: close modal and execute sensitive action
      const actionToRun = pendingSensitiveAction;
      setReAuthModalOpen(false);
      setPendingSensitiveAction(null);
      if (actionToRun) {
        await actionToRun();
      }
    } catch (err: any) {
      setReAuthError(err.message || 'Invalid administrative password.');
    }
  };

  // 1. Order Cancellation with Code
  const handleExecuteCancellation = async (e: React.FormEvent) => {
    e.preventDefault();
    setCancellationError(null);
    if (!cancellingOrder) return;

    if (!cancellationCodeInput.trim()) {
      setCancellationError('Cancellation authorization code is required.');
      return;
    }

    setIsCancelling(true);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/orders/${cancellingOrder.id}/cancel`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          confirmationCode: cancellationCodeInput.trim(),
          reason: cancellationReason || 'Administrator cancelled wrong order',
          adminEmail: user?.email
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cancellation rejected by security controller.');

      setCancellingOrder(null);
      setCancellationCodeInput('');
      setCancellationReason('');
      fetchAdminData();
    } catch (err: any) {
      setCancellationError(err.message);
    } finally {
      setIsCancelling(false);
    }
  };

  // 2. Order Problem Flagging
  const handleToggleFlagOrder = async (order: OrderRecord, flagState: boolean, reason?: string) => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/orders/${order.id}/flag`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          flagged: flagState,
          reason: reason || 'Flagged for manual investigation',
          adminEmail: user?.email
        })
      });
      if (res.ok) {
        setFlaggingOrder(null);
        setFlagReasonInput('');
        fetchAdminData();
      }
    } catch (err) {
      console.error('Failed to flag order', err);
    }
  };

  // 3. Order Manual Correction (Section 5)
  const handleExecuteCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctingOrder) return;
    if (!correctReasonInput.trim()) {
      showAdminToast('error', 'A mandatory reason is required for any manual correction.');
      return;
    }

    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/orders/${correctingOrder.id}/correct`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          recipientPhone: correctPhoneInput.trim() || undefined,
          notes: correctNotesInput.trim() || undefined,
          reason: correctReasonInput.trim(),
          adminEmail: user?.email
        })
      });
      const data = await res.json();
      if (!res.ok) {
        showAdminToast('error', data.error || 'Failed to correct order details.');
        return;
      }

      setCorrectingOrder(null);
      setCorrectPhoneInput('');
      setCorrectNotesInput('');
      setCorrectReasonInput('');
      showAdminToast('success', `Order ${correctingOrder.id} updated.`);
      fetchAdminData();
    } catch (err: any) {
      showAdminToast('error', err.message || 'Failed to update order.');
    }
  };

  // 3b. Admin-Only Deferred Background Verification Actions
  const handleRetryDeferredVerification = async (orderId: string) => {
    setBusyDeferredOrderId(orderId);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/deferred-verifications/${encodeURIComponent(orderId)}/retry`, {
        method: 'POST',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showAdminToast('error', data.error || 'Live re-verification attempt did not complete.');
        return;
      }
      showAdminToast(
        data.verified ? 'success' : 'error',
        data.verified
          ? `Order ${orderId} verified eligible and dispatched.`
          : `Order ${orderId}: ${data.order?.deferredVerification?.lastError || data.reason || 'Still unverified on carrier gateway.'}`
      );
      await fetchAdminData();
    } catch (err: any) {
      showAdminToast('error', err.message || 'Failed to retry verification.');
    } finally {
      setBusyDeferredOrderId(null);
    }
  };

  const handlePlaceDeferredNow = async (orderId: string) => {
    setBusyDeferredOrderId(orderId);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/deferred-verifications/${encodeURIComponent(orderId)}/place-now`, {
        method: 'POST',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showAdminToast('error', data.error || 'Could not dispatch order to carrier right now.');
        return;
      }
      showAdminToast('success', `Order ${orderId} manually placed with carrier.`);
      await fetchAdminData();
    } catch (err: any) {
      showAdminToast('error', err.message || 'Manual placement failed.');
    } finally {
      setBusyDeferredOrderId(null);
    }
  };

  // 3c. DataSika Provider Wallet, Catalog Sync & Live Order Carrier Sync
  const handleRefreshProviderWallet = async () => {
    setIsRefreshingProvider(true);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/provider-wallet?refresh=1', { headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showAdminToast('error', data.error || 'Could not refresh DataSika wallet balance.');
        return;
      }
      setProviderWalletConfigured(Boolean(data.configured));
      if (data.wallet) setProviderWallet(data.wallet);
      if (data.catalog) setProviderCatalog(data.catalog);
      showAdminToast('success', 'DataSika wallet balance & catalog refreshed.');
    } catch (err: any) {
      showAdminToast('error', err.message || 'Failed to refresh DataSika wallet.');
    } finally {
      setIsRefreshingProvider(false);
    }
  };

  const handleSyncProviderCatalog = async () => {
    setIsSyncingCatalog(true);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/products/sync-catalog', {
        method: 'POST',
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showAdminToast('error', data.error || 'Catalog synchronization failed.');
        return;
      }
      if (data.snapshot) setProviderCatalog(data.snapshot);
      showAdminToast('success', `Synced ${data.snapshot?.items?.length || 27} DataSika catalog products.`);
      await fetchAdminData();
    } catch (err: any) {
      showAdminToast('error', err.message || 'Failed to sync catalog.');
    } finally {
      setIsSyncingCatalog(false);
    }
  };

  const handleSyncOrderCarrierStatus = async (order: OrderRecord) => {
    setSyncingOrderCarrierId(order.id);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/track`, {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({})
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showAdminToast('error', data.error || 'Unable to check live carrier status.');
        return;
      }
      if (data.order) {
        setOrders(prev => prev.map(o => (o.id === data.order.id ? data.order : o)));
        if (inspectedOrder?.id === data.order.id) {
          setInspectedOrder(data.order);
        }
      }
      const statusLabel = data.providerStatus || data.order?.providerFulfillmentStatus || data.order?.lifecycleStatus || 'checked';
      showAdminToast(
        'success',
        `Order ${order.id} synced (${statusLabel}).`
      );
    } catch (err: any) {
      showAdminToast('error', err.message || 'Carrier status check failed.');
    } finally {
      setSyncingOrderCarrierId(null);
    }
  };

  // 4. Customer Suspension Toggle (Section 6)
  const handleToggleCustomerStatus = async (customer: CustomerRecord, newStatus: 'active' | 'suspended', reason: string, duration?: string) => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/customers/${customer.uid}/status`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          status: newStatus,
          reason,
          duration: newStatus === 'suspended' ? (duration || suspensionDuration) : undefined,
          adminEmail: user?.email
        })
      });
      if (res.ok) {
        setSuspendingCustomer(null);
        setSuspensionReasonInput('');
        fetchAdminData();
      }
    } catch (err) {
      console.error('Failed to update customer status', err);
    }
  };

  // 4B. Customer Wallet Balance Edit (Credit / Debit / Set Exact Balance)
  const openWalletAdjustModal = (customer: CustomerRecord) => {
    requestSensitiveAction(
      `Edit wallet balance for ${customer.email} (Current: GH₵ ${Number(customer.walletBalanceGhs || 0).toFixed(2)})`,
      async () => {
        setAdjustingWalletCustomer(customer);
        setWalletAdjustMode('credit');
        setWalletAmountInput('');
        setWalletReasonInput('');
      }
    );
  };

  const handleExecuteWalletAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingWalletCustomer) return;

    const amountNum = Number(walletAmountInput);
    if (!Number.isFinite(amountNum) || amountNum < 0 || (walletAdjustMode !== 'set' && amountNum <= 0)) {
      showAdminToast('error', 'Enter a valid positive amount in Ghana Cedis.');
      return;
    }

    if (!walletReasonInput.trim()) {
      showAdminToast('error', 'A mandatory audit reason is required to adjust a customer wallet balance.');
      return;
    }

    setIsAdjustingWallet(true);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/customers/${encodeURIComponent(adjustingWalletCustomer.uid)}/wallet`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          mode: walletAdjustMode,
          amountGhs: amountNum,
          reason: walletReasonInput.trim(),
          adminEmail: user?.email
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to update customer wallet balance.');
      }

      const updatedBal = Number(data?.walletBalanceGhs ?? 0);
      setCustomers(prev =>
        prev.map(c =>
          c.uid === adjustingWalletCustomer.uid ? { ...c, walletBalanceGhs: updatedBal } : c
        )
      );
      if (inspectedCustomer?.uid === adjustingWalletCustomer.uid) {
        setInspectedCustomer(prev => (prev ? { ...prev, walletBalanceGhs: updatedBal } : prev));
      }
      setAdjustingWalletCustomer(null);
      setWalletAmountInput('');
      setWalletReasonInput('');
      showAdminToast('success', `Updated ${adjustingWalletCustomer.displayName}'s wallet balance to GH₵ ${updatedBal.toFixed(2)}.`);
      fetchAdminData();
    } catch (err: any) {
      showAdminToast('error', err?.message || 'Could not update wallet balance.');
    } finally {
      setIsAdjustingWallet(false);
    }
  };

  // V4 Admin Ticket & Price Alert handlers
  const handleAdminTicketReply = async (ticketId: string, nextStatus?: TicketStatus) => {
    if (!adminReplyInput.trim()) return;
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/tickets/${ticketId}/reply`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          body: adminReplyInput.trim(),
          nextStatus,
          adminEmail: user?.email,
          adminName: user?.displayName || 'BundleBay Support'
        })
      });
      if (res.ok) {
        setAdminReplyInput('');
        fetchAdminData();
      }
    } catch (err) {
      console.error('Failed to send ticket reply', err);
    }
  };

  const handleAdminTicketStatusChange = async (ticketId: string, status: TicketStatus) => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/tickets/${ticketId}/status`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ status, adminEmail: user?.email })
      });
      if (res.ok) fetchAdminData();
    } catch (err) {
      console.error('Failed to update ticket status', err);
    }
  };

  const handleAdminInternalNote = async (ticketId: string) => {
    if (!internalNoteInput.trim()) return;
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/tickets/${ticketId}/internal-note`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          body: internalNoteInput.trim(),
          adminEmail: user?.email,
          adminName: user?.displayName
        })
      });
      if (res.ok) {
        setInternalNoteInput('');
        fetchAdminData();
      }
    } catch (err) {
      console.error('Failed to save internal note', err);
    }
  };

  const handleManualPriceAlertCheck = async () => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/price-alerts/run-check', {
        method: 'POST',
        headers,
        body: JSON.stringify({ adminEmail: user?.email })
      });
      if (res.ok) fetchAdminData();
    } catch (err) {
      console.error('Manual price alert check failed', err);
    }
  };

  // 5. Product Price Update (Section 8)
  const handleSaveProductPrice = async () => {
    if (!editingProduct) return;
    const priceNum = parseFloat(editPriceInput);
    if (isNaN(priceNum) || priceNum <= 0) {
      showAdminToast('error', 'Please enter a valid price in Ghana Cedis.');
      return;
    }

    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/products/update', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          bundleId: editingProduct.id,
          priceGhs: priceNum,
          adminEmail: user?.email
        })
      });
      if (res.ok) {
        const targetId = editingProduct.id;
        setProducts(prev => prev.map(p => p.id === targetId ? { ...p, priceGhs: priceNum } : p));
        setEditingProduct(null);
        setEditPriceInput('');
        fetchAdminData();
      }
    } catch (err) {
      console.error('Failed to update product price', err);
    }
  };

  // 6. Network Carrier Stock Switch (Section 8)
  const handleToggleNetworkSwitch = async (network: MobileNetwork, enabled: boolean) => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/network/toggle', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          network,
          enabled,
          adminEmail: user?.email
        })
      });
      if (res.ok) {
        fetchAdminData();
      }
    } catch (err) {
      console.error('Failed to toggle network stock switch', err);
    }
  };

  // 7. Speed Notices Configuration (Section 10)
  const handleSaveSpeedNotice = async (updatedNotice: NetworkSpeedNotice) => {
    const updated = speedNotices.map(n => n.network === updatedNotice.network ? updatedNotice : n);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/speed-notices', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          speedNotices: updated,
          adminEmail: user?.email
        })
      });
      if (res.ok) {
        setSpeedNotices(updated);
        setEditingSpeedNotice(null);
        fetchAdminData();
      }
    } catch (err) {
      console.error('Failed to save speed notices', err);
    }
  };

  // 8. Invite Admin (Section 3)
  const handleSendInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;

    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/invite', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          email: inviteEmail.trim(),
          role: inviteRole,
          permissions: invitePermissions,
          invitedBy: user?.email
        })
      });
      const data = await res.json();
      if (!res.ok) {
        showAdminToast('error', data.error || 'Failed to send invite.');
        return;
      }

      setNewlyCreatedInvite(data.invitation);
      setInviteEmail('');
      fetchAdminData();
    } catch (err: any) {
      showAdminToast('error', err.message || 'Failed to send invite.');
    }
  };

  // 9. Save Admin Permissions (Section 10)
  const handleSaveAdminPermissions = async () => {
    if (!editingAdminPermissions || !adminPermissionsState) return;

    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/team/${editingAdminPermissions.uid}/permissions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          permissions: adminPermissionsState,
          adminEmail: user?.email
        })
      });
      const data = await res.json();
      if (!res.ok) {
        showAdminToast('error', data.error || 'Failed to save permissions.');
        return;
      }

      setEditingAdminPermissions(null);
      setAdminPermissionsState(null);
      showAdminToast('success', 'Administrator permissions updated.');
      fetchAdminData();
    } catch (err: any) {
      showAdminToast('error', err.message || 'Failed to save permissions.');
    }
  };

  // 10. Toggle Admin Status / Delete Admin
  const handleToggleAdminStatus = async (adminAccount: UserAccount, newStatus: 'active' | 'suspended') => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/team/${adminAccount.uid}/status`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          status: newStatus,
          reason: `Admin status toggled to ${newStatus}`,
          adminEmail: user?.email
        })
      });
      const data = await res.json();
      if (!res.ok) {
        showAdminToast('error', data.error || 'Operation prevented by safety rules.');
        return;
      }
      showAdminToast('success', `${adminAccount.email} is now ${newStatus}.`);
      fetchAdminData();
    } catch (err: any) {
      showAdminToast('error', err.message || 'Failed to update admin status.');
    }
  };

  const handleDeleteAdmin = async (adminAccount: UserAccount, skipPrompt = false) => {
    if (!skipPrompt) {
      setAdminToDelete(adminAccount);
      return;
    }

    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/team/${adminAccount.uid}?adminEmail=${encodeURIComponent(user?.email || '')}`, {
        method: 'DELETE',
        headers
      });
      const data = await res.json();
      if (!res.ok) {
        showAdminToast('error', data.error || 'Failed to remove admin.');
        return;
      }
      setAdminToDelete(null);
      showAdminToast('success', `Revoked access for ${adminAccount.email}.`);
      fetchAdminData();
    } catch (err: any) {
      showAdminToast('error', err.message || 'Failed to remove admin.');
    }
  };

  // 11. Revoke Invitation
  const handleRevokeInvitation = async (invitationId: string) => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/invite/${invitationId}/revoke`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ adminEmail: user?.email })
      });
      if (res.ok) {
        fetchAdminData();
      }
    } catch (err) {
      console.error('Failed to revoke invitation', err);
    }
  };

  // 12. Manage Assigned Super Admin Purchase Emails (Super Admin only)
  const handleAddSuperAdminPurchaseEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = newPurchaseEmailInput.trim().toLowerCase();
    if (!cleanEmail) return;
    setIsUpdatingPurchaseEmails(true);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/team/super-admin-purchase-emails', {
        method: 'POST',
        headers,
        body: JSON.stringify({ email: cleanEmail })
      });
      const data = await res.json();
      if (!res.ok) {
        showAdminToast('error', data.error || 'Could not assign Super Admin email.');
        return;
      }
      if (data.superAdminPurchaseConfig) {
        setSuperAdminPurchaseConfig(data.superAdminPurchaseConfig);
      }
      setNewPurchaseEmailInput('');
      showAdminToast('success', `${cleanEmail} can now purchase bundles in customer login with the Admin Purchase Code.`);
      fetchAdminData();
    } catch (err: any) {
      showAdminToast('error', err.message || 'Failed to add email.');
    } finally {
      setIsUpdatingPurchaseEmails(false);
    }
  };

  const handleRemoveSuperAdminPurchaseEmail = async (targetEmail: string) => {
    setIsUpdatingPurchaseEmails(true);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(
        `/api/admin/team/super-admin-purchase-emails?email=${encodeURIComponent(targetEmail)}`,
        {
          method: 'DELETE',
          headers
        }
      );
      const data = await res.json();
      if (!res.ok) {
        showAdminToast('error', data.error || 'Could not remove assigned email.');
        return;
      }
      if (data.superAdminPurchaseConfig) {
        setSuperAdminPurchaseConfig(data.superAdminPurchaseConfig);
      }
      showAdminToast('success', `Revoked Admin Purchase Code access for ${targetEmail}.`);
      fetchAdminData();
    } catch (err: any) {
      showAdminToast('error', err.message || 'Failed to remove email.');
    } finally {
      setIsUpdatingPurchaseEmails(false);
    }
  };

  // Export Transactions as CSV (Section 7 & 9)
  const handleExportTransactionsCSV = () => {
    if (transactions.length === 0) {
      setSettingsFeedback({ type: 'error', message: 'No transactions available to export.' });
      return;
    }

    const headers = ['Transaction ID', 'Order ID', 'Reference', 'Amount GHS', 'Currency', 'Payment Method', 'Status', 'Verified', 'Paid At', 'Customer Phone', 'Customer Email'];
    const rows = transactions.map(t => [
      t.id,
      t.orderId,
      t.reference,
      t.amountGhs.toFixed(2),
      t.currency,
      `"${t.paymentMethod}"`,
      t.status,
      t.verified ? 'YES' : 'NO',
      t.paidAt,
      `"${t.customerPhone}"`,
      `"${t.customerEmail}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `bundlebay_transactions_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export Orders as CSV
  const handleExportOrdersCSV = () => {
    const list = filteredOrders.length > 0 ? filteredOrders : orders;
    if (list.length === 0) return;

    const headers = ['Order ID', 'Network', 'Bundle', 'Volume', 'Recipient Phone', 'Price GHS', 'Promo Code', 'Discount GHS', 'Payment Status', 'Lifecycle Status', 'Payment Ref', 'Created At'];
    const rows = list.map(o => [
      o.id,
      o.network,
      `"${o.bundleName}"`,
      `"${o.bundleSize}"`,
      `"${o.recipientPhone}"`,
      o.priceGhs.toFixed(2),
      o.promoCode || '',
      (o.discountGhs || 0).toFixed(2),
      o.paymentStatus,
      o.lifecycleStatus,
      o.paymentReference || '',
      o.createdAt
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `bundlebay_orders_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleToggleMaintenance = async (nextState: boolean) => {
    setSettingsFeedback(null);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/maintenance', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          maintenanceMode: nextState,
          maintenanceMessage: maintenanceMsgInput.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update maintenance mode.');
      setSystemConfig(data.systemConfig);
      setSettingsFeedback({
        type: 'success',
        message: nextState ? 'Storefront Maintenance Mode enabled.' : 'Storefront Maintenance Mode disabled — checkout is open.'
      });
      fetchAdminData();
    } catch (err: any) {
      setSettingsFeedback({ type: 'error', message: err.message || 'Maintenance update failed.' });
    }
  };

  const handleUpdateSupportNumber = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsFeedback(null);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/support-number', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          primaryNumber: supportNumInput.trim(),
          adminEmail: user?.email
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update support number.');
      setSettingsFeedback({ type: 'success', message: `WhatsApp support number saved as ${data.whatsappSupportNumber}` });
      fetchAdminData();
    } catch (err: any) {
      setSettingsFeedback({ type: 'error', message: err.message || 'Support number update failed.' });
    }
  };

  const handleTogglePromoVisibility = async (nextVisible: boolean) => {
    setSettingsFeedback(null);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/promos/visibility', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          promosVisible: nextVisible,
          promoBannerHeadline: promoBannerHeadlineInput.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update storefront promo visibility.');
      setSystemConfig(data.systemConfig);
      setSettingsFeedback({
        type: 'success',
        message: nextVisible
          ? 'Promos are now SHOWN on the storefront and checkout.'
          : 'Promos are now HIDDEN from the storefront and checkout.'
      });
      fetchAdminData();
    } catch (err: any) {
      setSettingsFeedback({ type: 'error', message: err.message || 'Could not update promo visibility.' });
    }
  };

  const handleSaveFounderContent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!founderForm) return;
    setSettingsFeedback(null);
    setIsSavingFounder(true);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/founder-content', {
        method: 'POST',
        headers,
        body: JSON.stringify(founderForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save About & Founder content.');
      if (data.founderContent) setFounderForm(data.founderContent);
      if (data.systemConfig) setSystemConfig(data.systemConfig);
      setSettingsFeedback({
        type: 'success',
        message: 'About & Founder page updated and published across the storefront.'
      });
      fetchAdminData();
    } catch (err: any) {
      setSettingsFeedback({ type: 'error', message: err.message || 'Could not update About & Founder content.' });
    } finally {
      setIsSavingFounder(false);
    }
  };

  const handleResetFounderContent = async () => {
    setSettingsFeedback(null);
    setIsSavingFounder(true);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/founder-content', {
        method: 'POST',
        headers,
        body: JSON.stringify({ resetToDefaults: true })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reset About & Founder content.');
      if (data.founderContent) setFounderForm(data.founderContent);
      if (data.systemConfig) setSystemConfig(data.systemConfig);
      setSettingsFeedback({
        type: 'success',
        message: 'About & Founder page restored to default copy.'
      });
      fetchAdminData();
    } catch (err: any) {
      setSettingsFeedback({ type: 'error', message: err.message || 'Reset failed.' });
    } finally {
      setIsSavingFounder(false);
    }
  };

  const handleCreatePromoCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsFeedback(null);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/promos', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          code: promoFormCode.trim().toUpperCase(),
          discountType: promoFormType,
          discountValue: Number(promoFormValue),
          minOrderGhs: promoFormMinOrder ? Number(promoFormMinOrder) : undefined,
          maxUses: promoFormMaxUses ? Number(promoFormMaxUses) : undefined,
          description: promoFormDesc.trim() || undefined,
          expiresAt: promoFormExpiresAt || undefined,
          expireExisting: promoExpireExisting
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create promo code.');
      setPromoFormCode('');
      setPromoFormValue('');
      setPromoFormMinOrder('');
      setPromoFormMaxUses('');
      setPromoFormDesc('');
      setPromoFormExpiresAt('');
      setPromoExpireExisting(false);
      setSettingsFeedback({
        type: 'success',
        message: `Promo code ${data.promo.code} created${!systemConfig?.promosVisible ? ' (Remember to click Show Promo on Storefront above).' : '.'}`
      });
      fetchAdminData();
    } catch (err: any) {
      setSettingsFeedback({ type: 'error', message: err.message || 'Could not create promo code.' });
    }
  };

  const handleStartEditPromo = (promo: PromoCodeRecord) => {
    setEditingPromoId(promo.id);
    setEditPromoCode(promo.code);
    setEditPromoType(promo.discountType);
    setEditPromoValue(String(promo.discountValue));
    setEditPromoMinOrder(promo.minOrderGhs ? String(promo.minOrderGhs) : '');
    setEditPromoExpiresAt(promo.expiresAt ? new Date(promo.expiresAt).toISOString().slice(0, 16) : '');
    setEditPromoDesc(promo.description || '');
  };

  const handleSaveEditPromo = async (promoId: string) => {
    setSettingsFeedback(null);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/promos/${promoId}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          code: editPromoCode.trim().toUpperCase(),
          discountType: editPromoType,
          discountValue: Number(editPromoValue),
          minOrderGhs: editPromoMinOrder ? Number(editPromoMinOrder) : '',
          expiresAt: editPromoExpiresAt || '',
          description: editPromoDesc.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update promo code.');
      setEditingPromoId(null);
      setSettingsFeedback({ type: 'success', message: `Promo code ${data.promo.code} updated.` });
      fetchAdminData();
    } catch (err: any) {
      setSettingsFeedback({ type: 'error', message: err.message || 'Could not update promo code.' });
    }
  };

  const handleExpirePromo = async (promoId: string) => {
    setSettingsFeedback(null);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/promos/${promoId}/expire`, { method: 'POST', headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to expire promo code.');
      setSettingsFeedback({ type: 'success', message: `Promo code ${data.promo.code} marked expired.` });
      fetchAdminData();
    } catch (err: any) {
      setSettingsFeedback({ type: 'error', message: err.message || 'Could not expire promo code.' });
    }
  };

  const handleTogglePromo = async (promoId: string) => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/promos/${promoId}/toggle`, { method: 'POST', headers });
      if (res.ok) fetchAdminData();
    } catch {
      // ignore
    }
  };

  const handleDeletePromo = async (promoId: string) => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/admin/promos/${promoId}`, { method: 'DELETE', headers });
      if (res.ok) fetchAdminData();
    } catch {
      // ignore
    }
  };

  const handleDownloadSystemBackup = async () => {
    setSettingsFeedback(null);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/backup/export', { headers });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Backup export failed.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `bundlebay-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setSettingsFeedback({ type: 'success', message: 'Full system backup snapshot downloaded.' });
    } catch (err: any) {
      setSettingsFeedback({ type: 'error', message: err.message || 'Could not download backup.' });
    }
  };

  // Filtered Lists
  const filteredOrders = useMemo(() => {
    return orders.filter(o => {
      if (orderNetworkFilter !== 'ALL' && o.network !== orderNetworkFilter) return false;
      if (orderStatusFilter !== 'ALL' && o.lifecycleStatus !== orderStatusFilter) return false;
      if (orderSearch.trim()) {
        const q = orderSearch.toLowerCase();
        return (
          o.id.toLowerCase().includes(q) ||
          o.recipientPhone.includes(q) ||
          o.bundleName.toLowerCase().includes(q) ||
          (o.userEmail && o.userEmail.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [orders, orderNetworkFilter, orderStatusFilter, orderSearch]);

  const filteredCustomers = useMemo(() => {
    return customers.filter(c => {
      if (!customerSearch.trim()) return true;
      const q = customerSearch.toLowerCase();
      return (
        c.displayName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.includes(q)
      );
    });
  }, [customers, customerSearch]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter(t => {
      if (transactionStatusFilter !== 'ALL' && t.status !== transactionStatusFilter) return false;
      if (!transactionSearch.trim()) return true;
      const q = transactionSearch.toLowerCase();
      return (
        t.reference.toLowerCase().includes(q) ||
        t.orderId.toLowerCase().includes(q) ||
        t.customerPhone.includes(q) ||
        (t.customerEmail || t.userEmail || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, transactionStatusFilter, transactionSearch]);

  const filteredAuditLogs = useMemo(() => {
    return auditLogs.filter(log => {
      if (auditActionFilter !== 'ALL' && log.action !== auditActionFilter) return false;
      return true;
    });
  }, [auditLogs, auditActionFilter]);

  // Compute live date-filtered analytics (Section 4 & 9)
  const computedAnalytics = useMemo(() => {
    const now = Date.now();
    let cutoff = 0;
    if (dateRange === 'today') cutoff = now - 24 * 3600 * 1000;
    else if (dateRange === '7d') cutoff = now - 7 * 24 * 3600 * 1000;
    else if (dateRange === '30d') cutoff = now - 30 * 24 * 3600 * 1000;

    const filteredTxns = transactions.filter(t => {
      if (cutoff === 0) return true;
      return new Date(t.paidAt).getTime() >= cutoff;
    });

    const filteredOrd = orders.filter(o => {
      if (cutoff === 0) return true;
      return new Date(o.createdAt).getTime() >= cutoff;
    });

    const verifiedRevenue = filteredTxns
      .filter(t => t.status === 'success' && t.verified)
      .reduce((acc, t) => acc + t.amountGhs, 0);

    const deliveredValue = filteredOrd
      .filter(o => o.lifecycleStatus === 'completed' && o.fulfillmentStatus === 'delivered')
      .reduce((acc, o) => acc + o.priceGhs, 0);

    const refundedAmount = filteredOrd
      .filter(o => o.lifecycleStatus === 'refunded')
      .reduce((acc, o) => acc + o.priceGhs, 0);

    const wholesaleLookup = new Map<string, number>();
    for (const p of products) {
      if (typeof p.wholesalePriceGhs === 'number' && p.wholesalePriceGhs > 0) {
        wholesaleLookup.set(p.id, p.wholesalePriceGhs);
      }
    }

    let supplierCost = 0;
    let heldForReviewCount = 0;
    let supplierRefundedCount = 0;
    for (const ord of filteredOrd) {
      if (ord.heldForReview || ord.providerFulfillmentStatus === 'HOLD') heldForReviewCount++;
      if (ord.supplierRefunded || ord.providerFulfillmentStatus === 'REFUNDED') supplierRefundedCount++;
      if (ord.lifecycleStatus === 'refunded' || ord.paymentStatus !== 'verified' || ord.supplierRefunded) continue;
      const cost =
        typeof ord.supplierCostGhs === 'number' && ord.supplierCostGhs > 0
          ? ord.supplierCostGhs
          : wholesaleLookup.get(ord.bundleId) || 0;
      supplierCost += cost;
    }
    const netProfit = Math.max(0, verifiedRevenue - supplierCost);

    const completed = filteredOrd.filter(o => o.lifecycleStatus === 'completed').length;
    const pending = filteredOrd.filter(o => ['awaiting_payment', 'payment_verified', 'fulfillment_pending', 'processing'].includes(o.lifecycleStatus)).length;
    const manualReview = filteredOrd.filter(o => o.lifecycleStatus === 'manual_review').length;
    const failed = filteredOrd.filter(o => o.lifecycleStatus === 'failed').length;
    const refundedCount = filteredOrd.filter(o => o.lifecycleStatus === 'refunded').length;

    const successRate = filteredOrd.length > 0 ? Math.round((completed / filteredOrd.length) * 100) : 100;

    const mtnCount = filteredOrd.filter(o => o.network === 'MTN').length;
    const telecelCount = filteredOrd.filter(o => o.network === 'Telecel').length;
    const atCount = filteredOrd.filter(o => o.network === 'AT').length;

    return {
      verifiedRevenue: Number(verifiedRevenue.toFixed(2)),
      deliveredValue: Number(deliveredValue.toFixed(2)),
      supplierCost: Number(supplierCost.toFixed(2)),
      netProfit: Number(netProfit.toFixed(2)),
      heldForReviewCount,
      supplierRefundedCount,
      refundedAmount: Number(refundedAmount.toFixed(2)),
      totalOrders: filteredOrd.length,
      completed,
      pending,
      manualReview,
      failed,
      refundedCount,
      successRate,
      networkBreakdown: {
        MTN: mtnCount,
        Telecel: telecelCount,
        AT: atCount
      }
    };
  }, [orders, transactions, products, dateRange]);

  // INVITATION ACCEPTANCE VIEW (if URL has ?invite=<code>)
  if (invitationTokenParam) {
    return (
      <div className="min-h-screen bb-page-canvas bb-theme-canvas text-slate-900 dark:text-white flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full p-8 rounded-3xl bb-surface-card border bb-card-border shadow-2xl space-y-6">
          <div className="w-14 h-14 rounded-2xl bb-btn-cta flex items-center justify-center mx-auto font-black">
            <Shield className="w-7 h-7" />
          </div>

          <div className="text-center">
            <h1 className="text-xl font-bold font-display text-slate-900 dark:text-white">Administrator Invitation</h1>
            <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1">
              BundleBay Ghana Control Centre · Single-Use Security Token
            </p>
          </div>

          {inviteAcceptError && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300">
              {inviteAcceptError}
            </div>
          )}

          {inviteAcceptSuccess ? (
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">Invitation Accepted!</div>
              <p className="text-[11px] text-slate-500 dark:text-neutral-400">Activating your administrative credentials...</p>
            </div>
          ) : invitationData ? (
            <form onSubmit={handleAcceptInviteSubmit} className="space-y-4">
              <div className="p-3.5 rounded-xl bb-surface-tint border bb-card-border space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-neutral-400">Invited Account:</span>
                  <span className="font-bold text-slate-900 dark:text-white font-mono">{invitationData.email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-neutral-400">Assigned Role:</span>
                  <span className="font-bold bb-theme-text uppercase">{invitationData.role}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-neutral-400">Expires:</span>
                  <span className="text-slate-700 dark:text-neutral-300 font-mono text-[11px]">
                    {new Date(invitationData.expiresAt).toLocaleString('en-GB')}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1">
                  Your Full Name
                </label>
                <input
                  type="text"
                  required
                  value={inviteAcceptName}
                  onChange={(e) => setInviteAcceptName(e.target.value)}
                  placeholder="e.g. Kwame Mensah"
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 px-4 text-xs font-bold rounded-xl bb-btn-cta transition-opacity cursor-pointer"
              >
                Accept Invitation & Activate Access
              </button>
            </form>
          ) : (
            <div className="text-center py-6 text-xs text-slate-500 dark:text-neutral-400">
              Validating token with BundleBay authority...
            </div>
          )}

          <div className="pt-2 text-center">
            <button
              onClick={onBackToStore}
              className="text-xs text-slate-500 dark:text-neutral-500 hover:text-slate-800 dark:hover:text-neutral-300 cursor-pointer"
            >
              Return to Marketplace
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ADMINISTRATIVE ACCESS GATEWAY VIA BACKEND LINK
  if (!isAuthenticated || !isAdmin || !user) {
    return (
      <div className="min-h-screen bb-page-canvas bb-theme-canvas text-slate-900 dark:text-white flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full space-y-6 p-8 rounded-3xl bb-surface-card border bb-card-border shadow-2xl">
          <div className="text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bb-theme-soft-badge border flex items-center justify-center mx-auto shadow-inner">
              <Shield className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-xl font-bold font-display tracking-tight text-slate-900 dark:text-white">
                BundleBay Control Centre
              </h1>
              <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1">
                Backend Administrative Web Link Access
              </p>
            </div>
          </div>

          {linkAuthError && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span>{linkAuthError}</span>
            </div>
          )}

          <div className="p-4 rounded-2xl bb-surface-tint border bb-card-border space-y-4 text-xs">
            <div className="flex items-center gap-2 text-slate-800 dark:text-neutral-200 font-semibold">
              <Key className="w-4 h-4 bb-theme-text" />
              <span>Verified Administrator Authentication</span>
            </div>
            <p className="text-slate-600 dark:text-neutral-400 leading-relaxed text-[11px]">
              Sign in with an authorized Google administrator account or verify a server-configured access key.
            </p>
            <button
              type="button"
              disabled={isAuthenticatingLink}
              onClick={handleGoogleAdminSignIn}
              className="w-full py-3 px-4 text-xs font-bold rounded-xl bb-surface-card border bb-card-border bb-card-border-hover text-slate-900 dark:text-white transition-colors shadow-sm disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
            >
              {isAuthenticatingLink ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Verifying Authorization...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4 bb-theme-text" />
                  <span>Sign In with Authorized Google Account</span>
                </>
              )}
            </button>

            <div className="relative flex items-center justify-center text-[10px] text-slate-500 dark:text-neutral-500">
              <span className="px-2 uppercase tracking-wider">Or Admin Access Key</span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAccessViaLink();
              }}
              className="space-y-2.5"
            >
              <input
                type="password"
                required
                value={accessKeyInput}
                onChange={(e) => setAccessKeyInput(e.target.value)}
                placeholder="Enter server administrative access key..."
                className="w-full px-3.5 py-2.5 text-xs font-mono rounded-xl border bb-card-border bb-surface-card text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
              />
              <button
                type="submit"
                disabled={isAuthenticatingLink || !accessKeyInput.trim()}
                className="w-full py-3 px-4 text-xs font-bold rounded-xl bb-btn-cta transition-opacity disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4" />
                <span>Unlock Control Centre</span>
              </button>
            </form>

            <div className="pt-2 border-t bb-card-border">
              <button
                type="button"
                onClick={() => setDevModalOpen(true)}
                className="w-full py-2.5 px-3 text-xs font-semibold rounded-xl border bb-card-border bb-card-border-hover bb-surface-card text-slate-700 dark:text-neutral-200 transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-4 h-4 bb-theme-text" />
                <span>Developer 2-Step Login (Preview Mode Friendly)</span>
              </button>
            </div>
          </div>

          <div className="pt-2 text-center border-t bb-card-border">
            <button
              onClick={onBackToStore}
              className="text-xs text-slate-500 dark:text-neutral-500 hover:text-slate-900 dark:hover:text-neutral-300 cursor-pointer transition-colors"
            >
              ← Return to Marketplace
            </button>
          </div>
        </div>

        <DevAdminModal
          isOpen={devModalOpen}
          onClose={() => setDevModalOpen(false)}
          onSuccess={() => {
            setDevModalOpen(false);
            fetchAdminData();
          }}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bb-page-canvas bb-theme-canvas text-slate-900 dark:text-neutral-100 font-sans flex flex-col antialiased">
      
      {/* Top Header */}
      <header className="border-b bb-card-border bb-surface-card backdrop-blur sticky top-0 z-30 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            className="p-1.5 rounded-lg bb-surface-tint border bb-card-border bb-card-border-hover text-slate-700 dark:text-neutral-300 transition-colors cursor-pointer shrink-0"
            title={isSidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {isSidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bb-btn-cta font-black flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-black tracking-tight text-slate-900 dark:text-white truncate">
                  BundleBay Control Centre
                </span>
                <span className="text-[9px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bb-theme-soft-badge border shrink-0 whitespace-nowrap">
                  {user.role === 'super_admin' ? 'SUPER ADMIN' : 'ADMIN'}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-neutral-400 hidden sm:block truncate">
                Ghana Operations Hub · Direct Authorization Active
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Quick Palette & Light/Dark Toggle */}
          <div className="hidden lg:flex items-center gap-1 px-2 py-1 rounded-xl bb-surface-tint border bb-card-border shrink-0">
            {THEME_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-theme-swatch="true"
                onClick={() => setTheme(opt.id)}
                title={`${opt.name} theme`}
                aria-label={`Switch theme to ${opt.name}`}
                style={{ backgroundColor: opt.swatchColor }}
                className={`w-4 h-4 rounded-full cursor-pointer transition-transform ${
                  theme === opt.id ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white scale-110' : 'opacity-70 hover:opacity-100'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={toggleDark}
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-2 rounded-lg bb-surface-tint border bb-card-border bb-card-border-hover text-slate-700 dark:text-neutral-300 transition-colors cursor-pointer shrink-0"
          >
            {isDark ? <Sun className="w-3.5 h-3.5 bb-theme-text" /> : <Moon className="w-3.5 h-3.5 bb-theme-text" />}
          </button>

          <button
            onClick={() => {
              const link = `${window.location.origin}/#control-centre`;
              navigator.clipboard.writeText(link);
              setCopiedLinkNotice(true);
              setTimeout(() => setCopiedLinkNotice(false), 2500);
            }}
            title="Copy your Control Centre portal link"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bb-surface-tint bb-card-border-hover text-xs bb-theme-text transition-colors cursor-pointer border bb-card-border shadow-xs whitespace-nowrap shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden sm:inline font-semibold">
              {copiedLinkNotice ? 'Web Link Copied!' : 'Copy Admin Web Link'}
            </span>
          </button>

          <button
            onClick={fetchAdminData}
            title="Refresh Data"
            className="p-2 rounded-lg bb-surface-tint border bb-card-border bb-card-border-hover text-slate-700 dark:text-neutral-300 transition-colors cursor-pointer flex items-center gap-1.5 text-xs whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin bb-theme-text' : 'bb-theme-text'}`} />
            <span className="hidden md:inline text-[11px] font-semibold">Sync State</span>
          </button>

          <button
            onClick={onBackToStore}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg bb-btn-cta transition-opacity cursor-pointer whitespace-nowrap shrink-0"
          >
            Public Storefront
          </button>
        </div>
      </header>

      {/* Main Workspace Body with Collapsible Sidebar */}
      <div className="flex flex-1 overflow-hidden">
        
        {/* COLLAPSIBLE SIDEBAR (Section 4) */}
        <aside
          className={`border-r bb-card-border bb-surface-card backdrop-blur transition-all duration-200 flex flex-col justify-between shrink-0 ${
            isSidebarCollapsed ? 'w-16' : 'w-64'
          }`}
        >
          <div className="p-3 space-y-1 overflow-y-auto">
            {/* Overview / Analytics */}
            {hasPermission('canViewAnalytics') && (
              <button
                onClick={() => setCurrentTab('overview')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                  currentTab === 'overview'
                    ? 'bb-nav-active shadow-xs'
                    : 'border-transparent text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                title="Overview & Analytics"
              >
                <BarChart3 className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && <span className="truncate">Dashboard Overview</span>}
              </button>
            )}

            {/* AI Copilot & Customer Requests */}
            <button
              onClick={() => setCurrentTab('ai_copilot')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                currentTab === 'ai_copilot'
                  ? 'bb-nav-active shadow-xs'
                  : 'border-transparent text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
              }`}
              title="AI Copilot & Requests"
            >
              <Bot className={`w-4 h-4 shrink-0 ${currentTab === 'ai_copilot' ? '' : 'bb-theme-text'}`} />
              {!isSidebarCollapsed && (
                <div className="flex items-center justify-between flex-1 min-w-0">
                  <span className="truncate">AI Copilot &amp; Requests</span>
                  {aiRequests.filter(r => r.status === 'new').length > 0 && (
                    <span className="text-[10px] bg-emerald-600 text-white px-1.5 py-0.2 rounded font-mono font-extrabold">
                      {aiRequests.filter(r => r.status === 'new').length}
                    </span>
                  )}
                </div>
              )}
            </button>

            {/* Orders */}
            {hasPermission('canViewOrders') && (
              <button
                onClick={() => setCurrentTab('orders')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                  currentTab === 'orders'
                    ? 'bb-nav-active shadow-xs'
                    : 'border-transparent text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                title="Orders"
              >
                <Package className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && (
                  <div className="flex items-center justify-between flex-1 min-w-0">
                    <span className="truncate">Order Manager</span>
                    <span className="text-[10px] bb-surface-tint border bb-card-border px-1.5 py-0.2 rounded font-mono text-slate-700 dark:text-neutral-300">
                      {orders.length}
                    </span>
                  </div>
                )}
              </button>
            )}

            {/* Customers */}
            {hasPermission('canViewCustomers') && (
              <button
                onClick={() => setCurrentTab('customers')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                  currentTab === 'customers'
                    ? 'bb-nav-active shadow-xs'
                    : 'border-transparent text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                title="Customers"
              >
                <Users className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && (
                  <div className="flex items-center justify-between flex-1 min-w-0">
                    <span className="truncate">Customers</span>
                    <span className="text-[10px] bb-surface-tint border bb-card-border px-1.5 py-0.2 rounded font-mono text-slate-700 dark:text-neutral-300">
                      {customers.length}
                    </span>
                  </div>
                )}
              </button>
            )}

            {/* Agent Sites Tracking & White-Label Management */}
            <button
              onClick={() => setCurrentTab('agent_sites')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                currentTab === 'agent_sites'
                  ? 'bb-nav-active shadow-xs'
                  : 'border-transparent text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
              }`}
              title="Agent Sites Tracker"
            >
              <Store className="w-4 h-4 shrink-0" />
              {!isSidebarCollapsed && (
                <div className="flex items-center justify-between flex-1 min-w-0">
                  <span className="truncate">Agent Sites</span>
                  <span className="text-[10px] bb-surface-tint border bb-card-border px-1.5 py-0.2 rounded font-mono bb-theme-text">
                    {agentSitesList.length}
                  </span>
                </div>
              )}
            </button>

            {/* Transactions Ledger */}
            {hasPermission('canViewTransactions') && (
              <button
                onClick={() => setCurrentTab('transactions')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                  currentTab === 'transactions'
                    ? 'bb-nav-active shadow-xs'
                    : 'border-transparent text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                title="Transactions Ledger"
              >
                <Receipt className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && <span className="truncate">Transactions Ledger</span>}
              </button>
            )}

            {/* Product Catalogue & Outage Switches */}
            {hasPermission('canManageProducts') && (
              <button
                onClick={() => setCurrentTab('catalogue')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                  currentTab === 'catalogue'
                    ? 'bb-nav-active shadow-xs'
                    : 'border-transparent text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                title="Catalogue & Stock"
              >
                <Settings className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && <span className="truncate">Catalogue & Stock</span>}
              </button>
            )}

            {/* Support Tickets Desk */}
            {hasPermission('canManageSupport') && (
              <button
                onClick={() => setCurrentTab('tickets')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                  currentTab === 'tickets'
                    ? 'bb-nav-active shadow-xs'
                    : 'border-transparent text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                title="Support Tickets"
              >
                <LifeBuoy className={`w-4 h-4 shrink-0 ${currentTab === 'tickets' ? '' : 'bb-theme-text'}`} />
                {!isSidebarCollapsed && (
                  <div className="flex items-center justify-between flex-1 min-w-0">
                    <span className="truncate">Support Tickets</span>
                    <span className="text-[10px] bb-surface-tint border bb-card-border px-1.5 py-0.2 rounded font-mono bb-theme-text">
                      {tickets.filter(t => ['Open', 'In Progress', 'Awaiting Customer'].includes(t.status)).length}
                    </span>
                  </div>
                )}
              </button>
            )}

            {/* Price Alerts Monitor */}
            {hasPermission('canManageProducts') && (
              <button
                onClick={() => setCurrentTab('price_alerts')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                  currentTab === 'price_alerts'
                    ? 'bb-nav-active shadow-xs'
                    : 'border-transparent text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                title="Price Alerts Monitor"
              >
                <BellRing className={`w-4 h-4 shrink-0 ${currentTab === 'price_alerts' ? '' : 'bb-theme-text'}`} />
                {!isSidebarCollapsed && (
                  <div className="flex items-center justify-between flex-1 min-w-0">
                    <span className="truncate">Price Alerts</span>
                    <span className="text-[10px] bb-surface-tint border bb-card-border px-1.5 py-0.2 rounded font-mono text-slate-700 dark:text-neutral-300">
                      {priceAlertsList.length}
                    </span>
                  </div>
                )}
              </button>
            )}

            {/* Number Verification Monitor */}
            {hasPermission('canViewOrders') && (
              <button
                onClick={() => setCurrentTab('verifications')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                  currentTab === 'verifications'
                    ? 'bb-nav-active shadow-xs'
                    : 'border-transparent text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                title="Number Verifications"
              >
                <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                {!isSidebarCollapsed && <span className="truncate">Number Verifications</span>}
              </button>
            )}

            {/* Delivery Speed Notices */}
            {(isSuperAdmin || hasPermission('canManageSettings')) && (
              <button
                onClick={() => setCurrentTab('speed_notices')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                  currentTab === 'speed_notices'
                    ? 'bb-nav-active shadow-xs'
                    : 'border-transparent text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                title="Speed Notices"
              >
                <Zap className={`w-4 h-4 shrink-0 ${currentTab === 'speed_notices' ? '' : 'bb-theme-text'}`} />
                {!isSidebarCollapsed && <span className="truncate">Speed Notices</span>}
              </button>
            )}

            {/* Administrator Team */}
            {(isSuperAdmin || hasPermission('canManageAdmins')) && (
              <button
                onClick={() => setCurrentTab('team')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                  currentTab === 'team'
                    ? 'bb-nav-active shadow-xs'
                    : 'border-transparent text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                title="Admin Team"
              >
                <Shield className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && (
                  <div className="flex items-center justify-between flex-1 min-w-0">
                    <span className="truncate">Admin Team</span>
                    <span className="text-[10px] bb-surface-tint border bb-card-border px-1.5 py-0.2 rounded font-mono text-slate-700 dark:text-neutral-300">
                      {teamAdmins.length}
                    </span>
                  </div>
                )}
              </button>
            )}

            {/* Immutable Audit Logs */}
            {(isSuperAdmin || hasPermission('canViewAnalytics')) && (
              <button
                onClick={() => setCurrentTab('audit')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                  currentTab === 'audit'
                    ? 'bb-nav-active shadow-xs'
                    : 'border-transparent text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                title="Audit Trail"
              >
                <FileText className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && <span className="truncate">Audit Trail</span>}
              </button>
            )}

            {/* Settings & Gateways */}
            {hasPermission('canManageSettings') && (
              <button
                onClick={() => setCurrentTab('settings')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                  currentTab === 'settings'
                    ? 'bb-nav-active shadow-xs'
                    : 'border-transparent text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                title="Gateways & Support"
              >
                <PhoneCall className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && <span className="truncate">Gateways & Support</span>}
              </button>
            )}
          </div>

          {/* Bottom Sidebar: Admin Profile & Logout */}
          <div className="p-3 border-t bb-card-border">
            {!isSidebarCollapsed ? (
              <div className="space-y-2">
                <div className="p-2.5 rounded-xl bb-surface-tint border bb-card-border">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{user.displayName}</div>
                  <div className="text-[10px] text-slate-500 dark:text-neutral-400 truncate font-mono">{user.email}</div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                    <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold">Active Session</span>
                  </div>
                </div>
                <button
                  onClick={() => {
                    logout();
                    onBackToStore();
                  }}
                  className="w-full py-2 px-3 text-[11px] font-bold rounded-lg border bb-card-border hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:border-rose-300 dark:hover:border-rose-900 transition-colors cursor-pointer"
                >
                  Terminate Session
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  logout();
                  onBackToStore();
                }}
                title="Terminate Session"
                className="w-full p-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg flex items-center justify-center cursor-pointer"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}
          </div>
        </aside>

        {/* MAIN CONTENT VIEW */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">
          
          {/* VIEW 1: DASHBOARD OVERVIEW & ANALYTICS (Section 4 & 9) */}
          {currentTab === 'overview' && (
            <div className="space-y-6">
              
              {/* Header with Date-Range Selector */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold font-display text-slate-900 dark:text-white">
                    Operational Performance & Verified Revenue
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                    Calculated from actual Paystack ledger and live telecom carrier dispatches.
                  </p>
                </div>

                {/* Date range toggle buttons */}
                <div className="flex items-center gap-1 p-1 bb-surface-card border bb-card-border rounded-xl text-xs">
                  <button
                    onClick={() => setDateRange('today')}
                    className={`px-3 py-1.5 font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      dateRange === 'today' ? 'bb-btn-cta' : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Today
                  </button>
                  <button
                    onClick={() => setDateRange('7d')}
                    className={`px-3 py-1.5 font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      dateRange === '7d' ? 'bb-btn-cta' : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Last 7D
                  </button>
                  <button
                    onClick={() => setDateRange('30d')}
                    className={`px-3 py-1.5 font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      dateRange === '30d' ? 'bb-btn-cta' : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Last 30D
                  </button>
                  <button
                    onClick={() => setDateRange('all')}
                    className={`px-3 py-1.5 font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      dateRange === 'all' ? 'bb-btn-cta' : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    All Time
                  </button>
                </div>
              </div>

              {/* Immediate Unverified MTN Orders Alert Panel */}
              {(() => {
                const unverifiedOrders = orders.filter(
                  o =>
                    o.isUnverifiedMtnOrder &&
                    !['completed', 'refunded', 'cancelled'].includes(o.lifecycleStatus)
                );
                const unreadUnverifiedAi = aiRequests.filter(
                  r => r.status === 'new' && r.title?.toLowerCase().includes('unverified mtn')
                );
                if (unverifiedOrders.length === 0 && unreadUnverifiedAi.length === 0) return null;

                return (
                  <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 space-y-3 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                          <BellRing className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-sm font-bold text-amber-950 dark:text-amber-100">
                              Unverified MTN Up2U Orders — Admin Notification
                            </h3>
                            <span className="px-2 py-0.5 rounded-md bg-amber-600 text-white text-[10px] font-bold tabular-nums">
                              {Math.max(unverifiedOrders.length, unreadUnverifiedAi.length)} Active
                            </span>
                          </div>
                          <p className="text-[11px] text-amber-800 dark:text-amber-300">
                            Customers confirmed the delayed-delivery notice and submitted orders for unverified MTN numbers.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {unreadUnverifiedAi.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setCurrentTab('ai_copilot')}
                            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-[11px] font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100/60 cursor-pointer whitespace-nowrap"
                          >
                            AI Requests ({unreadUnverifiedAi.length})
                          </button>
                        )}
                        {hasPermission('canViewOrders') && (
                          <button
                            type="button"
                            onClick={() => setCurrentTab('orders')}
                            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                          >
                            Review All Orders →
                          </button>
                        )}
                      </div>
                    </div>

                    {unverifiedOrders.length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {unverifiedOrders.slice(0, 6).map((ord) => (
                          <div
                            key={ord.id}
                            className="p-3 rounded-xl bg-white/85 dark:bg-slate-900/75 border border-amber-200 dark:border-amber-800/70 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-slate-950 dark:text-white">{ord.id}</span>
                                <span className="font-mono font-bold text-amber-800 dark:text-amber-300">{ord.recipientPhone}</span>
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                                {ord.bundleName} · GH₵ {ord.priceGhs.toFixed(2)} ·{' '}
                                <span className={ord.paymentStatus === 'verified' ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-amber-700 dark:text-amber-400'}>
                                  {ord.paymentStatus === 'verified' ? 'Paid' : 'Awaiting Payment'}
                                </span>
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setOrderSearch(ord.id);
                                setInspectedOrder(ord);
                                setCurrentTab('orders');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bb-btn-cta text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Inspect
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* DataSika Wallet & Margin Telemetry Strip */}
              <div className="p-4 sm:p-5 rounded-2xl bb-surface-card border bb-card-border flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 flex-1">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 dark:text-neutral-400 block">
                      DataSika API Balance
                    </span>
                    <span className="text-lg font-black bb-theme-text tabular-nums">
                      {providerWallet ? `GH₵ ${providerWallet.balanceGhs.toFixed(2)}` : '—'}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-neutral-400 block">
                      {providerWalletConfigured ? 'Live Wallet Linked' : 'API Key Required'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 dark:text-neutral-400 block">
                      Key Spendable / Cap
                    </span>
                    <span className="text-lg font-black bb-theme-text tabular-nums">
                      {providerWallet ? `GH₵ ${providerWallet.spendableBalanceGhs.toFixed(2)}` : '—'}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-neutral-400 block">
                      {providerWallet?.capRemainingGhs !== null && providerWallet?.capRemainingGhs !== undefined
                        ? `Cap left: GH₵ ${providerWallet.capRemainingGhs.toFixed(2)}`
                        : 'No key spend cap'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 dark:text-neutral-400 block">
                      Est. Net Profit
                    </span>
                    <span className="text-lg font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                      GH₵ {computedAnalytics.netProfit.toFixed(2)}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-neutral-400 block">
                      Supplier cost: GH₵ {computedAnalytics.supplierCost.toFixed(2)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 dark:text-neutral-400 block">
                      Held / Supplier Refunds
                    </span>
                    <span className="text-lg font-black text-slate-900 dark:text-white tabular-nums">
                      {computedAnalytics.heldForReviewCount} / {computedAnalytics.supplierRefundedCount}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-neutral-400 block">
                      MTN Review Hold · Auto-Refunds
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {providerCatalog && providerCatalog.unavailableNetworks && providerCatalog.unavailableNetworks.length > 0 && (
                    <span className="px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/50 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                      Paused upstream: {providerCatalog.unavailableNetworks.join(', ')}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleRefreshProviderWallet}
                    disabled={isRefreshingProvider}
                    className="px-3 py-2 rounded-xl bb-surface-tint border bb-card-border bb-card-border-hover text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 bb-theme-text ${isRefreshingProvider ? 'animate-spin' : ''}`} />
                    <span>Refresh Balance</span>
                  </button>
                </div>
              </div>

              {/* Top 8 KPI Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* 1. Verified Payment Revenue */}
                <div className="p-5 rounded-2xl bb-surface-card border bb-card-border space-y-1 shadow-xs">
                  <span className="text-xs text-slate-500 dark:text-neutral-400 font-medium">Verified Payment Revenue</span>
                  <div className="text-2xl font-black bb-theme-text tabular-nums">
                    GH₵ {computedAnalytics.verifiedRevenue.toFixed(2)}
                  </div>
                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium">
                    <TrendingUp className="w-3 h-3" /> Delivered Order Value: GH₵ {computedAnalytics.deliveredValue.toFixed(2)}
                  </span>
                </div>

                {/* 2. Total Orders */}
                <div className="p-5 rounded-2xl bb-surface-card border bb-card-border space-y-1 shadow-xs">
                  <span className="text-xs text-slate-500 dark:text-neutral-400 font-medium">Total Orders Placed</span>
                  <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                    {computedAnalytics.totalOrders}
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-neutral-400">
                    {computedAnalytics.completed} delivered · {computedAnalytics.pending} pending
                  </span>
                </div>

                {/* 3. Fulfilment Success Rate */}
                <div className="p-5 rounded-2xl bb-surface-card border bb-card-border space-y-1 shadow-xs">
                  <span className="text-xs text-slate-500 dark:text-neutral-400 font-medium">Fulfilment Success Rate</span>
                  <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {computedAnalytics.successRate}%
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-neutral-400">
                    Carrier gateway dispatch reliability
                  </span>
                </div>

                {/* 4. Total Registered Customers */}
                <div className="p-5 rounded-2xl bb-surface-card border bb-card-border space-y-1 shadow-xs">
                  <span className="text-xs text-slate-500 dark:text-neutral-400 font-medium">All Customers</span>
                  <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                    {customers.length}
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-neutral-400">
                    {customers.filter(c => c.status === 'active').length} active accounts
                  </span>
                </div>

                {/* 5. Open Support Tickets */}
                <div className="p-5 rounded-2xl bb-surface-card border bb-card-border space-y-1 shadow-xs">
                  <span className="text-xs text-slate-500 dark:text-neutral-400 font-medium">Open Support Tickets</span>
                  <div className="text-2xl font-black bb-theme-text tabular-nums">
                    {tickets.filter(t => ['Open', 'In Progress', 'Awaiting Customer'].includes(t.status)).length}
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-neutral-400">
                    {tickets.length} total support cases logged
                  </span>
                </div>

                {/* 6. Active Price Alerts & Verifications */}
                <div className="p-5 rounded-2xl bb-surface-card border bb-card-border space-y-1 shadow-xs">
                  <span className="text-xs text-slate-500 dark:text-neutral-400 font-medium">Price Alerts & Verifier</span>
                  <div className="text-2xl font-black bb-theme-text tabular-nums">
                    {priceAlertsList.filter(a => a.status === 'active').length} Active
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-neutral-400">
                    {priceAlertsList.filter(a => a.status === 'triggered').length} triggered · {verificationLogs.length} checks
                  </span>
                </div>

                {/* 7. Requires Manual Review & Refunds */}
                <div className="p-5 rounded-2xl bb-surface-card border bb-card-border space-y-1 shadow-xs">
                  <span className="text-xs text-slate-500 dark:text-neutral-400 font-medium">Manual Review & Refunds</span>
                  <div className="text-2xl font-black text-rose-600 dark:text-rose-400 tabular-nums">
                    GH₵ {computedAnalytics.refundedAmount.toFixed(2)}
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-neutral-400">
                    {computedAnalytics.manualReview} review · {computedAnalytics.refundedCount} refunds
                  </span>
                </div>

                {/* 8. Active Administrators & Failed */}
                <div className="p-5 rounded-2xl bb-surface-card border bb-card-border space-y-1 shadow-xs">
                  <span className="text-xs text-slate-500 dark:text-neutral-400 font-medium">Team & Failed Orders</span>
                  <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                    {teamAdmins.filter(a => a.status === 'active').length} Admins
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-neutral-400">
                    {computedAnalytics.failed} failed payment orders
                  </span>
                </div>
              </div>

              {/* Carrier Network Breakdown Charts */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="p-5 rounded-2xl bb-surface-card border bb-card-border space-y-3 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-yellow-400">MTN Ghana</span>
                    <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                      {computedAnalytics.networkBreakdown.MTN} orders
                    </span>
                  </div>
                  <div className="w-full bb-surface-tint rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-amber-400 h-2 rounded-full transition-all duration-500"
                      style={{
                        width: `${computedAnalytics.totalOrders ? (computedAnalytics.networkBreakdown.MTN / computedAnalytics.totalOrders) * 100 : 0}%`
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-neutral-400">Non-expiry flexi packs lead overall volume</p>
                </div>

                <div className="p-5 rounded-2xl bb-surface-card border bb-card-border space-y-3 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">Telecel Ghana</span>
                    <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                      {computedAnalytics.networkBreakdown.Telecel} orders
                    </span>
                  </div>
                  <div className="w-full bb-surface-tint rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-rose-500 h-2 rounded-full transition-all duration-500"
                      style={{
                        width: `${computedAnalytics.totalOrders ? (computedAnalytics.networkBreakdown.Telecel / computedAnalytics.totalOrders) * 100 : 0}%`
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-neutral-400">Telecel Fast Lane delivery orders</p>
                </div>

                <div className="p-5 rounded-2xl bb-surface-card border bb-card-border space-y-3 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">AT Ghana</span>
                    <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                      {computedAnalytics.networkBreakdown.AT} orders
                    </span>
                  </div>
                  <div className="w-full bb-surface-tint rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-blue-500 h-2 rounded-full transition-all duration-500"
                      style={{
                        width: `${computedAnalytics.totalOrders ? (computedAnalytics.networkBreakdown.AT / computedAnalytics.totalOrders) * 100 : 0}%`
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-neutral-400">AT Big Time non-expiry bundles</p>
                </div>
              </div>

              {/* Customer Referral Program Snapshot */}
              <div className="p-5 rounded-2xl bb-surface-card border bb-card-border space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bb-theme-soft-badge border flex items-center justify-center shrink-0">
                      <Gift className="w-4 h-4 bb-theme-text" />
                    </div>
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                        Customer Referral Program (5 Qualified Orders = GH₵ 1.00 Credit)
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                        Credits unlock only after all 5 invited friends place at least 1 paid order and never expire.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl bb-surface-tint border bb-card-border">
                    <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 dark:text-neutral-400 block">
                      Total Referrals
                    </span>
                    <span className="text-xl font-black text-slate-950 dark:text-white tabular-nums">
                      {adminReferrals?.totalReferrals ?? 0}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bb-surface-tint border bb-card-border">
                    <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 dark:text-neutral-400 block">
                      Qualified (1+ Order)
                    </span>
                    <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {adminReferrals?.qualifiedReferrals ?? 0}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-neutral-400 block">
                      {adminReferrals?.pendingReferrals ?? 0} awaiting 1st order
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bb-surface-tint border bb-card-border">
                    <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 dark:text-neutral-400 block">
                      Active Unspent Credits
                    </span>
                    <span className="text-xl font-black bb-theme-text tabular-nums">
                      GH₵ {(adminReferrals?.activeCreditsHeldGhs ?? 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bb-surface-tint border bb-card-border">
                    <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 dark:text-neutral-400 block">
                      Total Credits Unlocked
                    </span>
                    <span className="text-xl font-black text-slate-950 dark:text-white tabular-nums">
                      GH₵ {(adminReferrals?.totalCreditsIssuedGhs ?? 0).toFixed(2)}
                    </span>
                  </div>
                </div>

                {adminReferrals && adminReferrals.topReferrers.length > 0 && (
                  <div className="overflow-x-auto rounded-xl border bb-card-border">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b bb-card-border bb-surface-tint text-[10px] uppercase text-slate-500 dark:text-neutral-400">
                          <th className="py-2 px-3">Referrer</th>
                          <th className="py-2 px-3">Code</th>
                          <th className="py-2 px-3 text-center">Qualified</th>
                          <th className="py-2 px-3 text-center">Cycle Progress</th>
                          <th className="py-2 px-3 text-right">Available Credit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-neutral-800">
                        {adminReferrals.topReferrers.slice(0, 5).map((ref) => (
                          <tr key={ref.uid}>
                            <td className="py-2 px-3 font-medium text-slate-900 dark:text-white">
                              {ref.displayName || ref.email}
                            </td>
                            <td className="py-2 px-3 font-mono font-bold bb-theme-text">{ref.referralCode}</td>
                            <td className="py-2 px-3 text-center font-mono tabular-nums">{ref.qualifiedCount}</td>
                            <td className="py-2 px-3 text-center font-mono tabular-nums">{ref.cycleProgress} / 5</td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              GH₵ {ref.creditsGhs.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

            </div>
          )}

          {/* VIEW 2: ORDER MANAGEMENT (Section 5) */}
          {currentTab === 'orders' && (
            <div className="space-y-4">
              
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">Order Management</h2>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                    Real-time order inspection, problem flagging, manual correction, and protected cancellation.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-xs text-slate-600 dark:text-neutral-400">
                    Showing <strong>{filteredOrders.length}</strong> of {orders.length} orders
                  </div>
                  <button
                    onClick={handleExportOrdersCSV}
                    className="px-3 py-1.5 text-xs font-bold rounded-xl bb-surface-card border bb-card-border bb-card-border-hover text-slate-900 dark:text-white flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 bb-theme-text" />
                    <span>Export Orders (CSV)</span>
                  </button>
                </div>
              </div>

              {/* Admin-Only Background Verification Monitor (never shown in customer storefront) */}
              {(() => {
                const byId = new Map<string, {
                  orderId: string;
                  recipientPhone: string;
                  bundleName: string;
                  network: MobileNetwork;
                  priceGhs: number;
                  lifecycleStatus: string;
                  providerOrderReference?: string;
                  flaggedForReview?: boolean;
                  flaggedReason?: string;
                  deferredVerification?: DeferredVerificationState;
                  fullOrder?: OrderRecord;
                }>();

                for (const item of deferredQueue) {
                  byId.set(item.orderId.toUpperCase(), { ...item });
                }
                for (const o of orders) {
                  if (o.deferredVerification) {
                    const prev = byId.get(o.id.toUpperCase());
                    byId.set(o.id.toUpperCase(), {
                      orderId: o.id,
                      recipientPhone: o.recipientPhone,
                      bundleName: o.bundleName,
                      network: o.network,
                      priceGhs: o.priceGhs,
                      lifecycleStatus: o.lifecycleStatus,
                      providerOrderReference: o.providerOrderReference,
                      flaggedForReview: o.flaggedForReview,
                      flaggedReason: o.flaggedReason,
                      deferredVerification: o.deferredVerification || prev?.deferredVerification,
                      fullOrder: o
                    });
                  }
                }

                const deferredEntries = Array.from(byId.values());
                if (deferredEntries.length === 0) return null;

                const activeCount = deferredEntries.filter(
                  e => e.deferredVerification?.status === 'pending'
                ).length;
                const reviewCount = deferredEntries.filter(
                  e =>
                    e.deferredVerification?.status === 'timed_out_placed' ||
                    e.deferredVerification?.status === 'ineligible_placed'
                ).length;

                return (
                  <div className="rounded-2xl border bb-theme-border bb-surface-card p-4 space-y-3 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 bb-theme-text shrink-0" />
                        <div>
                          <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                            Background MTN Verification Queue (Admin-Only)
                          </h3>
                          <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                            {activeCount} checking in background · {reviewCount} placed after 1–2m window for admin review
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={fetchAdminData}
                        className="px-2.5 py-1.5 rounded-lg bb-surface-tint border bb-card-border bb-card-border-hover text-[11px] font-semibold text-slate-700 dark:text-neutral-200 flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Refresh Queue</span>
                      </button>
                    </div>

                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {deferredEntries.map((entry) => {
                        const dv = entry.deferredVerification;
                        const status = dv?.status || 'pending';
                        const isBusy = busyDeferredOrderId === entry.orderId;
                        const statusLabel =
                          status === 'verified'
                            ? 'Verified & Dispatched'
                            : status === 'timed_out_placed'
                            ? 'Timed Out (1–2m) · Placed for Review'
                            : status === 'ineligible_placed'
                            ? 'Ineligible · Placed for Review'
                            : `Checking (${dv?.attempts || 0} attempts)`;

                        const statusTone =
                          status === 'verified'
                            ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/60'
                            : status === 'pending'
                            ? 'bb-theme-soft-badge'
                            : 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800/60';

                        return (
                          <div
                            key={entry.orderId}
                            className="p-3 rounded-xl bb-surface-tint border bb-card-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold bb-theme-text">{entry.orderId}</span>
                                <span className="font-mono text-slate-800 dark:text-neutral-200">{entry.recipientPhone}</span>
                                <span className="text-slate-500 dark:text-neutral-400">· {entry.bundleName}</span>
                                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${statusTone}`}>
                                  {statusLabel}
                                </span>
                              </div>
                              {(dv?.lastError || entry.flaggedReason) && (
                                <p className="text-[11px] text-slate-500 dark:text-neutral-400 truncate">
                                  {dv?.lastError || entry.flaggedReason}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {entry.fullOrder && (
                                <button
                                  type="button"
                                  onClick={() => setInspectedOrder(entry.fullOrder!)}
                                  className="px-2.5 py-1.5 rounded-lg bb-surface-card border bb-card-border bb-card-border-hover text-[11px] font-semibold text-slate-700 dark:text-neutral-200 cursor-pointer"
                                >
                                  Inspect
                                </button>
                              )}
                              {hasPermission('canManageOrders') && status !== 'verified' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRetryDeferredVerification(entry.orderId)}
                                  className="px-2.5 py-1.5 rounded-lg bb-theme-soft-badge border text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                                >
                                  {isBusy ? 'Working...' : 'Retry Verify (7s)'}
                                </button>
                              )}
                              {hasPermission('canManageOrders') && !entry.providerOrderReference && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handlePlaceDeferredNow(entry.orderId)}
                                  className="px-2.5 py-1.5 rounded-lg bb-btn-cta text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                                >
                                  Place Order Now
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Filters toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search by Order ID, Phone, Customer Email, Package..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border bb-card-border bb-surface-card text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)] font-mono"
                  />
                </div>

                <select
                  value={orderNetworkFilter}
                  onChange={(e) => setOrderNetworkFilter(e.target.value as any)}
                  className="bb-surface-card border bb-card-border rounded-xl text-xs py-2 px-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                >
                  <option value="ALL">All Networks</option>
                  <option value="MTN">MTN Ghana</option>
                  <option value="Telecel">Telecel Ghana</option>
                  <option value="AT">AT Ghana</option>
                </select>

                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="bb-surface-card border bb-card-border rounded-xl text-xs py-2 px-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                >
                  <option value="ALL">All Lifecycle Statuses</option>
                  <option value="completed">Completed / Delivered</option>
                  <option value="manual_review">Requires Manual Review</option>
                  <option value="awaiting_payment">Awaiting Payment</option>
                  <option value="refunded">Refunded / Cancelled</option>
                  <option value="failed">Failed</option>
                </select>
              </div>

              {/* Orders Table */}
              <div className="rounded-2xl border bb-card-border bb-surface-card overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b bb-card-border bb-surface-tint text-slate-500 dark:text-neutral-400 uppercase font-bold text-[10px] tracking-wider">
                        <th className="py-3 px-4">Order ID</th>
                        <th className="py-3 px-4">Network</th>
                        <th className="py-3 px-4">Package</th>
                        <th className="py-3 px-4">Recipient Phone</th>
                        <th className="py-3 px-4 text-right">Price (GHS)</th>
                        <th className="py-3 px-4">Payment</th>
                        <th className="py-3 px-4">Lifecycle Status</th>
                        <th className="py-3 px-4 text-right">Interventions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-neutral-800">
                      {filteredOrders.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-neutral-500 text-xs">
                            No orders matching the specified filter criteria.
                          </td>
                        </tr>
                      ) : (
                        filteredOrders.map((o) => (
                          <tr key={o.id} className="hover:bg-black/[0.02] dark:hover:bg-neutral-800/40 transition-colors">
                            <td className="py-3 px-4 font-mono font-bold bb-theme-text">
                              <div className="flex items-center gap-1.5">
                                {o.flaggedForReview && (
                                  <span title={o.flaggedReason || 'Flagged for review'}>
                                    <Flag className="w-3.5 h-3.5 text-rose-500 fill-rose-500 dark:text-rose-400 dark:fill-rose-400" />
                                  </span>
                                )}
                                <span>{o.id}</span>
                              </div>
                            </td>
                            <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                              {o.network}
                            </td>
                            <td className="py-3 px-4 text-slate-700 dark:text-neutral-200">
                              <div>{o.bundleName}</div>
                              {o.agentSlug && (
                                <span className="inline-block mt-0.5 text-[10px] px-1.5 py-0.2 rounded bb-theme-soft-badge border font-mono">
                                  Agent: {o.agentSlug}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-700 dark:text-neutral-300">
                              {o.recipientPhone}
                            </td>
                            <td className="py-3 px-4 text-right font-black tabular-nums text-slate-900 dark:text-white">
                              GH₵ {o.priceGhs.toFixed(2)}
                            </td>
                            <td className="py-3 px-4">
                              <span className={`text-[11px] font-semibold capitalize ${
                                o.paymentStatus === 'verified' ? 'text-emerald-600 dark:text-emerald-400' :
                                o.paymentStatus === 'failed' ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-neutral-400'
                              }`}>
                                {o.paymentStatus}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                                  o.lifecycleStatus === 'completed' ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40' :
                                  o.lifecycleStatus === 'manual_review' ? 'bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-400 border border-amber-200 dark:border-amber-800/40' :
                                  o.lifecycleStatus === 'refunded' ? 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/40' :
                                  'bb-surface-tint text-slate-700 dark:text-neutral-300 border bb-card-border'
                                }`}>
                                  {o.lifecycleStatus.replace('_', ' ')}
                                </span>
                                {(o.heldForReview || o.providerFulfillmentStatus === 'HOLD') && o.lifecycleStatus !== 'completed' && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-700/50">
                                    Held for Review
                                  </span>
                                )}
                                {(o.supplierRefunded || o.providerFulfillmentStatus === 'REFUNDED') && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-700/50">
                                    Supplier Refunded
                                  </span>
                                )}
                              </div>
                              {o.providerOrderReference && (
                                <div className="mt-1 text-[10px] font-mono text-slate-500 dark:text-neutral-400">
                                  Ref: {o.providerOrderReference}
                                </div>
                              )}
                              {o.deferredVerification && (
                                <div className="mt-1 text-[10px] font-semibold bb-theme-text">
                                  {o.deferredVerification.status === 'pending'
                                    ? `BG Verify: Checking (${o.deferredVerification.attempts})`
                                    : o.deferredVerification.status === 'verified'
                                    ? 'BG Verify: Passed'
                                    : 'BG Verify: Admin Review'}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  onClick={() => setInspectedOrder(o)}
                                  className="p-1.5 rounded bb-surface-tint border bb-card-border bb-card-border-hover text-slate-700 dark:text-neutral-300 transition-colors cursor-pointer"
                                  title="Inspect Details"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>

                                {hasPermission('canManageOrders') && (
                                  <>
                                    <button
                                      onClick={() => {
                                        setFlaggingOrder(o);
                                        setFlagReasonInput(o.flaggedReason || '');
                                      }}
                                      className={`p-1.5 rounded border transition-colors cursor-pointer ${
                                        o.flaggedForReview
                                          ? 'bg-rose-50 dark:bg-rose-900/60 border-rose-200 dark:border-rose-700 text-rose-600 dark:text-rose-300'
                                          : 'bb-surface-tint bb-card-border bb-card-border-hover text-slate-700 dark:text-neutral-300'
                                      }`}
                                      title={o.flaggedForReview ? 'Edit Problem Flag' : 'Flag for Problem Review'}
                                    >
                                      <Flag className="w-3.5 h-3.5" />
                                    </button>

                                    <button
                                      onClick={() => {
                                        setCorrectingOrder(o);
                                        setCorrectPhoneInput(o.recipientPhone);
                                        setCorrectNotesInput(o.notes || '');
                                        setCorrectReasonInput('');
                                      }}
                                      className="p-1.5 rounded bb-surface-tint border bb-card-border bb-card-border-hover text-slate-700 dark:text-neutral-300 transition-colors cursor-pointer"
                                      title="Manual Correction"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}

                                {hasPermission('canCancelOrders') && o.lifecycleStatus !== 'refunded' && (
                                  <button
                                    onClick={() => {
                                      setCancellingOrder(o);
                                      setCancellationCodeInput('');
                                      setCancellationError(null);
                                    }}
                                    className="px-2 py-1 text-[10px] font-bold rounded bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900 border border-rose-200 dark:border-rose-800/50 transition-colors cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}

          {/* VIEW 3: CUSTOMER MANAGEMENT & WALLET MONITORING (Section 6) */}
          {currentTab === 'customers' && (
            <div className="space-y-4">
              
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">Customer Accounts &amp; Wallets</h2>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                    Monitor customer wallet balances, Paystack top-ups (4% fee), edit balances with audit logs, and manage account suspensions.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl border bb-card-border bb-surface-card p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setCustomersSubView('directory')}
                      className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                        customersSubView === 'directory'
                          ? 'bb-btn-cta shadow-xs'
                          : 'text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Customer Directory ({customers.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomersSubView('wallet_ledger')}
                      className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                        customersSubView === 'wallet_ledger'
                          ? 'bb-btn-cta shadow-xs'
                          : 'text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Wallet &amp; Top-Up Ledger ({walletTransactionsList.length})
                    </button>
                  </div>

                  <div className="relative w-64">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
                    <input
                      type="text"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Search name, email, phone..."
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border bb-card-border bb-surface-card text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                    />
                  </div>
                </div>
              </div>

              {/* Wallet Platform Monitoring Summary KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl border bb-card-border bb-surface-card shadow-xs space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
                    Total Wallet Balances Held
                  </span>
                  <div className="text-xl font-black font-display text-emerald-600 dark:text-emerald-400 tabular-nums">
                    GH₵ {(walletSummary?.totalCustomerBalancesGhs ?? customers.reduce((s, c) => s + Number(c.walletBalanceGhs || 0), 0)).toFixed(2)}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-neutral-500">Live combined customer liability</p>
                </div>

                <div className="p-4 rounded-2xl border bb-card-border bb-surface-card shadow-xs space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
                    Total Paystack Top-Ups Credited
                  </span>
                  <div className="text-xl font-black font-display bb-theme-text tabular-nums">
                    GH₵ {(walletSummary?.totalTopUpsCreditedGhs ?? 0).toFixed(2)}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-neutral-500">Net customer credits added</p>
                </div>

                <div className="p-4 rounded-2xl border bb-card-border bb-surface-card shadow-xs space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
                    4% Paystack Top-Up Fees
                  </span>
                  <div className="text-xl font-black font-display bb-theme-text tabular-nums">
                    GH₵ {(walletSummary?.totalPaystackFeesGhs ?? 0).toFixed(2)}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-neutral-500">Gateway fees collected on top-ups</p>
                </div>

                <div className="p-4 rounded-2xl border bb-card-border bb-surface-card shadow-xs space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
                    Wallet Purchases &amp; Admin Credits
                  </span>
                  <div className="text-xl font-black font-display text-slate-900 dark:text-white tabular-nums">
                    GH₵ {(walletSummary?.totalWalletSpendGhs ?? 0).toFixed(2)}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-neutral-500">
                    Admin Credits: GH₵ {(walletSummary?.totalAdminCreditsGhs ?? 0).toFixed(2)}
                  </p>
                </div>
              </div>

              {customersSubView === 'directory' ? (
                /* Customers Table */
                <div className="rounded-2xl border bb-card-border bb-surface-card overflow-hidden shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b bb-card-border bb-surface-tint text-slate-500 dark:text-neutral-400 uppercase font-bold text-[10px] tracking-wider">
                          <th className="py-3 px-4">Customer</th>
                          <th className="py-3 px-4">Contact Phone</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Wallet Balance</th>
                          <th className="py-3 px-4 text-center">Orders</th>
                          <th className="py-3 px-4 text-right">Lifetime Spend</th>
                          <th className="py-3 px-4">Member Since</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-neutral-800">
                        {filteredCustomers.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-neutral-500 text-xs">
                              No customers found.
                            </td>
                          </tr>
                        ) : (
                          filteredCustomers.map(c => (
                            <tr key={c.uid} className="hover:bg-black/[0.02] dark:hover:bg-neutral-800/40 transition-colors">
                              <td className="py-3 px-4">
                                <div className="font-bold text-slate-900 dark:text-white">{c.displayName}</div>
                                <div className="text-[11px] text-slate-500 dark:text-neutral-400 font-mono">{c.email}</div>
                                {c.registeredAgentSlug && (
                                  <span className="inline-block mt-0.5 text-[10px] px-1.5 py-0.5 rounded bb-theme-soft-badge border font-mono">
                                    Agent: {c.registeredAgentSlug}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 font-mono text-slate-700 dark:text-neutral-300">
                                {c.phone}
                              </td>
                              <td className="py-3 px-4">
                                <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded ${
                                  c.status === 'active'
                                    ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40'
                                    : 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/40'
                                }`}>
                                  {c.status}
                                </span>
                                {c.status === 'suspended' && (c.suspensionDuration || c.suspendedUntil) && (
                                  <div className="text-[10px] text-rose-600 dark:text-rose-300 mt-1">
                                    {c.suspensionDuration || 'Suspended'}{c.suspendedUntil ? ` (until ${new Date(c.suspendedUntil).toLocaleDateString()})` : ''}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="font-black font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                                  GH₵ {Number(c.walletBalanceGhs || 0).toFixed(2)}
                                </div>
                                {Number(c.totalToppedUpGhs || 0) > 0 && (
                                  <div className="text-[10px] text-slate-500 dark:text-neutral-500 tabular-nums">
                                    Top-ups: GH₵ {Number(c.totalToppedUpGhs || 0).toFixed(2)}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 text-center font-bold text-slate-900 dark:text-white">
                                {c.orderCount}
                              </td>
                              <td className="py-3 px-4 text-right font-black tabular-nums bb-theme-text">
                                GH₵ {c.totalSpentGhs.toFixed(2)}
                              </td>
                              <td className="py-3 px-4 text-slate-500 dark:text-neutral-400 text-[11px]">
                                {new Date(c.createdAt).toLocaleDateString('en-GB')}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    onClick={() => setInspectedCustomer(c)}
                                    className="p-1.5 rounded bb-surface-tint border bb-card-border bb-card-border-hover text-slate-700 dark:text-neutral-300 cursor-pointer"
                                    title="View Customer Profile & History"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>

                                  {hasPermission('canManageCustomers') && (
                                    <button
                                      type="button"
                                      onClick={() => openWalletAdjustModal(c)}
                                      className="px-2.5 py-1 text-[10px] font-bold rounded bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900 border border-emerald-200 dark:border-emerald-800/60 cursor-pointer inline-flex items-center gap-1"
                                      title="Edit Customer Wallet Balance"
                                    >
                                      <Wallet className="w-3 h-3" />
                                      <span>Edit Bal</span>
                                    </button>
                                  )}

                                  {hasPermission('canManageCustomers') && (
                                    <button
                                      onClick={() => {
                                        requestSensitiveAction(
                                          `${c.status === 'active' ? 'Suspend' : 'Reactivate'} customer account ${c.email}`,
                                          async () => {
                                            setSuspendingCustomer(c);
                                            setSuspensionReasonInput(c.suspensionReason || '');
                                          }
                                        );
                                      }}
                                      className={`px-2.5 py-1 text-[10px] font-bold rounded border transition-colors cursor-pointer ${
                                        c.status === 'active'
                                          ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900 border-rose-200 dark:border-rose-800/50'
                                          : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900 border-emerald-200 dark:border-emerald-800/50'
                                      }`}
                                    >
                                      {c.status === 'active' ? 'Suspend' : 'Reactivate'}
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                /* Platform Wallet & Top-Up Ledger */
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {(['ALL', 'topup', 'purchase', 'voucher_mint', 'voucher_claim', 'refund', 'admin_credit', 'admin_debit', 'admin_set'] as const).map(t => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setWalletTypeFilter(t)}
                          className={`px-3 py-1.5 rounded-xl font-bold capitalize border transition-colors cursor-pointer ${
                            walletTypeFilter === t
                              ? 'bb-btn-cta border-transparent shadow-xs'
                              : 'bb-surface-card text-slate-700 dark:text-neutral-300 bb-card-border bb-card-border-hover'
                          }`}
                        >
                          {t === 'ALL' ? 'All Entries' : t.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border bb-card-border bb-surface-card overflow-hidden shadow-xs">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b bb-card-border bb-surface-tint text-slate-500 dark:text-neutral-400 uppercase font-bold text-[10px] tracking-wider">
                            <th className="py-3 px-4">Type</th>
                            <th className="py-3 px-4">Customer</th>
                            <th className="py-3 px-4">Reference &amp; Note</th>
                            <th className="py-3 px-4 text-right">Amount</th>
                            <th className="py-3 px-4 text-right">4% Fee / Paid</th>
                            <th className="py-3 px-4 text-right">Before → After</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4 text-right">Timestamp</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-neutral-800">
                          {walletTransactionsList
                            .filter(wt => {
                              if (walletTypeFilter !== 'ALL' && wt.type !== walletTypeFilter) return false;
                              if (customerSearch.trim()) {
                                const q = customerSearch.toLowerCase();
                                return (
                                  wt.userEmail.toLowerCase().includes(q) ||
                                  wt.reference.toLowerCase().includes(q) ||
                                  wt.note.toLowerCase().includes(q)
                                );
                              }
                              return true;
                            })
                            .map(wt => {
                              const isCredit =
                                wt.type === 'topup' ||
                                wt.type === 'refund' ||
                                wt.type === 'voucher_claim' ||
                                wt.type === 'admin_credit' ||
                                (wt.type === 'admin_set' && wt.balanceAfterGhs >= wt.balanceBeforeGhs);
                              return (
                                <tr key={wt.id} className="hover:bg-black/[0.02] dark:hover:bg-neutral-800/40 transition-colors">
                                  <td className="py-3 px-4">
                                    <span className={`inline-flex items-center gap-1 text-[10px] uppercase font-bold px-2 py-0.5 rounded ${
                                      isCredit
                                        ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40'
                                        : 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/40'
                                    }`}>
                                      {isCredit ? <ArrowDownLeft className="w-3 h-3" /> : <ArrowUpRight className="w-3 h-3" />}
                                      {wt.type.replace('_', ' ')}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 font-mono text-slate-700 dark:text-neutral-300">
                                    {wt.userEmail}
                                  </td>
                                  <td className="py-3 px-4 max-w-xs">
                                    <div className="font-mono bb-theme-text font-semibold text-[11px]">{wt.reference}</div>
                                    <div className="text-[11px] text-slate-600 dark:text-neutral-300 truncate">{wt.note}</div>
                                    {wt.adminEmail && (
                                      <div className="text-[10px] bb-theme-text">Admin: {wt.adminEmail}</div>
                                    )}
                                  </td>
                                  <td className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${
                                    isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                                  }`}>
                                    {isCredit ? '+' : '-'}GH₵ {wt.amountGhs.toFixed(2)}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono text-[11px] text-slate-600 dark:text-neutral-300 tabular-nums">
                                    {wt.feeGhs ? (
                                      <>
                                        <div>Fee: GH₵ {wt.feeGhs.toFixed(2)}</div>
                                        <div className="text-slate-500 dark:text-neutral-500">Paid: GH₵ {(wt.totalPaidGhs ?? wt.amountGhs + wt.feeGhs).toFixed(2)}</div>
                                      </>
                                    ) : '—'}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono text-[11px] text-slate-600 dark:text-neutral-300 tabular-nums whitespace-nowrap">
                                    GH₵ {wt.balanceBeforeGhs.toFixed(2)} → <strong className="text-slate-900 dark:text-white">GH₵ {wt.balanceAfterGhs.toFixed(2)}</strong>
                                  </td>
                                  <td className="py-3 px-4">
                                    <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded ${
                                      wt.status === 'completed'
                                        ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40'
                                        : wt.status === 'pending'
                                        ? 'bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-400 border border-amber-200 dark:border-amber-800/40'
                                        : 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/40'
                                    }`}>
                                      {wt.status}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 text-right text-slate-500 dark:text-neutral-400 text-[11px] whitespace-nowrap">
                                    {new Date(wt.createdAt).toLocaleString('en-GB')}
                                  </td>
                                </tr>
                              );
                            })}
                          {walletTransactionsList.length === 0 && (
                            <tr>
                              <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-neutral-500 text-xs">
                                No wallet or top-up transactions recorded yet.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

            </div>
          )}

          {/* VIEW 4: PAYMENT AND TRANSACTION MANAGEMENT (Section 7) */}
          {currentTab === 'transactions' && (
            <div className="space-y-4">
              
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">Payment & Transaction Ledger</h2>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                    Verified Paystack settlements with immutable timestamps and CSV export.
                  </p>
                </div>

                <button
                  onClick={handleExportTransactionsCSV}
                  className="px-3.5 py-2 text-xs font-bold rounded-xl bb-surface-card border bb-card-border bb-card-border-hover text-slate-800 dark:text-white flex items-center gap-2 cursor-pointer transition-colors shadow-xs"
                >
                  <Download className="w-4 h-4 bb-theme-text" />
                  <span>Export Transactions (CSV)</span>
                </button>
              </div>

              {/* Filter bar */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
                  <input
                    type="text"
                    value={transactionSearch}
                    onChange={(e) => setTransactionSearch(e.target.value)}
                    placeholder="Search by Paystack reference, order ID, phone, email..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border bb-card-border bb-surface-card text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)] font-mono"
                  />
                </div>

                <select
                  value={transactionStatusFilter}
                  onChange={(e) => setTransactionStatusFilter(e.target.value)}
                  className="bb-surface-card border bb-card-border rounded-xl text-xs py-2 px-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                >
                  <option value="ALL">All Payment Statuses</option>
                  <option value="success">Success / Verified</option>
                  <option value="failed">Failed Payment</option>
                  <option value="refunded">Refunded</option>
                </select>
              </div>

              {/* Transactions Table */}
              <div className="rounded-2xl border bb-card-border bb-surface-card overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b bb-card-border bb-surface-tint text-slate-500 dark:text-neutral-400 uppercase font-bold text-[10px] tracking-wider">
                        <th className="py-3 px-4">Reference</th>
                        <th className="py-3 px-4">Order ID</th>
                        <th className="py-3 px-4">Customer Phone</th>
                        <th className="py-3 px-4">Channel</th>
                        <th className="py-3 px-4 text-right">Amount (GHS)</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-neutral-800">
                      {filteredTransactions.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-slate-500 dark:text-neutral-500 text-xs">
                            No transactions found.
                          </td>
                        </tr>
                      ) : (
                        filteredTransactions.map(t => (
                          <tr key={t.id} className="hover:bg-black/[0.02] dark:hover:bg-neutral-800/40 transition-colors">
                            <td className="py-3 px-4 font-mono font-bold bb-theme-text">
                              {t.reference}
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-700 dark:text-neutral-300">
                              {t.orderId}
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-700 dark:text-neutral-300">
                              {t.customerPhone}
                            </td>
                            <td className="py-3 px-4 text-slate-700 dark:text-neutral-300">
                              {t.paymentMethod}
                            </td>
                            <td className="py-3 px-4 text-right font-black tabular-nums text-slate-900 dark:text-white">
                              GH₵ {t.amountGhs.toFixed(2)}
                            </td>
                            <td className="py-3 px-4">
                              <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded ${
                                t.status === 'success'
                                  ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40'
                                  : 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/40'
                              }`}>
                                {t.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right text-slate-500 dark:text-neutral-400 text-[11px] whitespace-nowrap">
                              {new Date(t.paidAt).toLocaleString('en-GB')}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}

          {/* VIEW 5: PRODUCT AND PRICING MANAGEMENT (Section 8) */}
          {currentTab === 'catalogue' && (
            <div className="space-y-6">
              
              {/* Emergency Network Stock Outage Switches */}
              <div className="p-6 rounded-2xl bb-surface-card border bb-card-border shadow-xs space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 bb-theme-text" />
                    Carrier Network Outage Controls (Stock Switches)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1">
                    If an upstream carrier network suffers outages or runs out of stock, close the network here to prevent customer purchasing immediately.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                  <div className="p-4 rounded-xl bb-surface-tint border bb-card-border flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-yellow-600 dark:text-yellow-400">MTN Ghana Data</span>
                      <span className="text-[11px] text-slate-500 dark:text-neutral-400 block">
                        {systemConfig?.mtnEnabled ? 'Operational' : 'CLOSED (Out of Stock)'}
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        requestSensitiveAction(
                          `Toggle MTN network stock availability to ${!systemConfig?.mtnEnabled ? 'Operational' : 'Closed'}`,
                          async () => handleToggleNetworkSwitch('MTN', !systemConfig?.mtnEnabled)
                        );
                      }}
                      className="cursor-pointer"
                    >
                      {systemConfig?.mtnEnabled ? (
                        <ToggleRight className="w-8 h-8 text-emerald-500 dark:text-emerald-400" />
                      ) : (
                        <ToggleLeft className="w-8 h-8 text-slate-400 dark:text-neutral-600" />
                      )}
                    </button>
                  </div>

                  <div className="p-4 rounded-xl bb-surface-tint border bb-card-border flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-rose-600 dark:text-rose-400">Telecel Ghana Data</span>
                      <span className="text-[11px] text-slate-500 dark:text-neutral-400 block">
                        {systemConfig?.telecelEnabled ? 'Operational' : 'CLOSED (Out of Stock)'}
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        requestSensitiveAction(
                          `Toggle Telecel network stock availability to ${!systemConfig?.telecelEnabled ? 'Operational' : 'Closed'}`,
                          async () => handleToggleNetworkSwitch('Telecel', !systemConfig?.telecelEnabled)
                        );
                      }}
                      className="cursor-pointer"
                    >
                      {systemConfig?.telecelEnabled ? (
                        <ToggleRight className="w-8 h-8 text-emerald-500 dark:text-emerald-400" />
                      ) : (
                        <ToggleLeft className="w-8 h-8 text-slate-400 dark:text-neutral-600" />
                      )}
                    </button>
                  </div>

                  <div className="p-4 rounded-xl bb-surface-tint border bb-card-border flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-blue-600 dark:text-blue-400">AT Ghana Data</span>
                      <span className="text-[11px] text-slate-500 dark:text-neutral-400 block">
                        {systemConfig?.atEnabled ? 'Operational' : 'CLOSED (Out of Stock)'}
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        requestSensitiveAction(
                          `Toggle AT network stock availability to ${!systemConfig?.atEnabled ? 'Operational' : 'Closed'}`,
                          async () => handleToggleNetworkSwitch('AT', !systemConfig?.atEnabled)
                        );
                      }}
                      className="cursor-pointer"
                    >
                      {systemConfig?.atEnabled ? (
                        <ToggleRight className="w-8 h-8 text-emerald-500 dark:text-emerald-400" />
                      ) : (
                        <ToggleLeft className="w-8 h-8 text-slate-400 dark:text-neutral-600" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Product Pricing Table */}
              <div className="rounded-2xl border bb-card-border bb-surface-card shadow-xs overflow-hidden">
                <div className="p-4 border-b bb-card-border flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                      Product Catalogue & Selling Prices ({products.length} bundles)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5">
                      Live DataSika wholesale costs synced alongside your customer selling prices and margins.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {providerCatalog && providerCatalog.unavailableNetworks && providerCatalog.unavailableNetworks.length > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/50 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                        Paused upstream: {providerCatalog.unavailableNetworks.join(', ')}
                      </span>
                    )}
                    {hasPermission('canManageProducts') && (
                      <button
                        type="button"
                        onClick={handleSyncProviderCatalog}
                        disabled={isSyncingCatalog}
                        className="px-3 py-1.5 rounded-lg bb-surface-tint border bb-card-border bb-card-border-hover text-xs font-bold text-slate-800 dark:text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 bb-theme-text ${isSyncingCatalog ? 'animate-spin' : ''}`} />
                        <span>Sync Live Catalog</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-neutral-800 text-xs">
                  {products.map((p) => {
                    const wholesale = typeof p.wholesalePriceGhs === 'number' ? p.wholesalePriceGhs : 0;
                    const margin = wholesale > 0 ? p.priceGhs - wholesale : 0;
                    return (
                      <div key={p.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-white text-sm">{p.name}</span>
                            <span className="text-[10px] px-2 py-0.5 rounded bb-surface-tint border bb-card-border text-slate-700 dark:text-neutral-300 font-mono">
                              {p.network}
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-neutral-400">{p.validity}</span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5 font-mono">
                            {p.providerPlanCode || p.datamartPlanCode}
                            {p.datasikaProductId ? ` · ID: ${p.datasikaProductId.slice(0, 8)}…` : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-5 shrink-0">
                          {wholesale > 0 && (
                            <div className="text-right">
                              <span className="text-slate-500 dark:text-neutral-400 text-[10px] block">Wholesale Cost</span>
                              <span className="text-xs font-bold text-slate-700 dark:text-neutral-300 tabular-nums">
                                GH₵ {wholesale.toFixed(2)}
                              </span>
                            </div>
                          )}

                          <div className="text-right">
                            <span className="text-slate-500 dark:text-neutral-400 text-[10px] block">Selling Price</span>
                            <span className="text-base font-black bb-theme-text tabular-nums">
                              GH₵ {p.priceGhs.toFixed(2)}
                            </span>
                          </div>

                          {wholesale > 0 && (
                            <div className="text-right">
                              <span className="text-slate-500 dark:text-neutral-400 text-[10px] block">Net Margin</span>
                              <span className={`text-xs font-black tabular-nums ${margin >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                {margin >= 0 ? '+' : ''}GH₵ {margin.toFixed(2)}
                              </span>
                            </div>
                          )}

                          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded ${
                            p.inStock
                              ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40'
                              : 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/40'
                          }`}>
                            {p.inStock ? 'In Stock' : 'Out of Stock'}
                          </span>

                          {hasPermission('canManageProducts') && (
                            <button
                              onClick={() => {
                                setEditingProduct(p);
                                setEditPriceInput(p.priceGhs.toFixed(2));
                              }}
                              className="px-3 py-1.5 text-xs font-bold rounded-lg bb-btn-cta transition-colors cursor-pointer"
                            >
                              Edit Price
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

            </div>
          )}

          {/* VIEW 6: DELIVERY SPEED NOTICES MANAGER (Section 10 & Screenshot 1) */}
          {currentTab === 'speed_notices' && (
            <div className="space-y-6">
              
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
                    Customer-Facing Delivery Speed Notices
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                    Configure operational speed banners shown on the public marketplace (e.g. Telecel fast lane ~1h 7m).
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {speedNotices.map((notice, idx) => (
                  <div key={idx} className="p-5 rounded-2xl bb-surface-card border bb-card-border shadow-xs space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className={`w-3 h-3 rounded-full ${
                          notice.network === 'MTN' ? 'bg-yellow-400' :
                          notice.network === 'Telecel' ? 'bg-rose-500' : 'bg-blue-500'
                        }`} />
                        <span className="font-bold text-slate-900 dark:text-white text-sm">{notice.network} Ghana Speed Notice</span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className={`text-[11px] font-bold ${notice.enabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-neutral-500'}`}>
                          {notice.enabled ? 'Banner Active on Storefront' : 'Hidden from Storefront'}
                        </span>
                        <button
                          onClick={() => {
                            handleSaveSpeedNotice({ ...notice, enabled: !notice.enabled });
                          }}
                          className="cursor-pointer"
                        >
                          {notice.enabled ? (
                            <ToggleRight className="w-8 h-8 text-emerald-500 dark:text-emerald-400" />
                          ) : (
                            <ToggleLeft className="w-8 h-8 text-slate-400 dark:text-neutral-600" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bb-surface-tint border bb-card-border space-y-1">
                      <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">{notice.headline}</div>
                      <div className="text-[11px] text-slate-600 dark:text-neutral-400">{notice.subtext}</div>
                      <div className="text-[10px] text-slate-500 dark:text-neutral-500 pt-1">
                        Current Estimated Fulfilment Time: <strong className="text-slate-900 dark:text-white font-mono">{notice.speedEta}</strong>
                      </div>
                    </div>

                    <div>
                      <button
                        onClick={() => {
                          setEditingSpeedNotice(notice);
                        }}
                        className="px-3 py-1.5 text-xs font-bold rounded-lg bb-surface-tint border bb-card-border bb-card-border-hover text-slate-800 dark:text-neutral-200 cursor-pointer"
                      >
                        Edit Notice Text
                      </button>
                    </div>
                  </div>
                ))}
              </div>

            </div>
          )}

          {/* VIEW 7: ADMINISTRATOR TEAM & HIERARCHY (Section 2, 3 & 10) */}
          {currentTab === 'team' && (
            <div className="space-y-6">
              
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">Administrator Hierarchy & Access Control</h2>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                    Multi-admin hierarchy with fine-grained permission assignments and protection for the last Super Admin.
                  </p>
                </div>

                {isSuperAdmin && (
                  <button
                    onClick={() => {
                      requestSensitiveAction(
                        'Generate new administrator invitation',
                        async () => {
                          setInviteModalOpen(true);
                          setNewlyCreatedInvite(null);
                        }
                      );
                    }}
                    className="px-3.5 py-2 text-xs font-bold rounded-xl bb-btn-cta flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>Invite Administrator</span>
                  </button>
                )}
              </div>

              {/* Active Admin Accounts Table */}
              <div className="rounded-2xl border bb-card-border bb-surface-card overflow-hidden shadow-xs">
                <div className="p-4 border-b bb-card-border">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                    Authorized Administrators ({teamAdmins.length})
                  </h3>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-neutral-800 text-xs">
                  {teamAdmins.map(admin => {
                    const isSelf = admin.email.toLowerCase() === user.email.toLowerCase();

                    return (
                      <div key={admin.uid} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-white text-sm">{admin.displayName}</span>
                            <span className={`text-[9px] uppercase font-bold px-2 py-0.5 rounded ${
                              admin.role === 'super_admin'
                                ? 'bb-theme-soft-badge border'
                                : 'bb-surface-tint border bb-card-border text-slate-700 dark:text-neutral-300'
                            }`}>
                              {admin.role}
                            </span>
                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                              admin.status === 'active'
                                ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40'
                                : 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/40'
                            }`}>
                              {admin.status}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-neutral-400 font-mono mt-0.5">{admin.email}</div>
                          <div className="text-[10px] text-slate-500 dark:text-neutral-500 mt-1">
                            Added: {new Date(admin.createdAt).toLocaleDateString('en-GB')} · Last Login: {admin.lastLoginAt ? new Date(admin.lastLoginAt).toLocaleString('en-GB') : 'Never'}
                          </div>
                        </div>

                        {/* Actions for Super Admin */}
                        {isSuperAdmin && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => {
                                requestSensitiveAction(
                                  `Edit permissions for ${admin.email}`,
                                  async () => {
                                    setEditingAdminPermissions(admin);
                                    setAdminPermissionsState(admin.permissions || {
                                      canViewOrders: true,
                                      canManageOrders: true,
                                      canCancelOrders: false,
                                      canViewCustomers: true,
                                      canManageCustomers: false,
                                      canManageProducts: true,
                                      canViewTransactions: true,
                                      canReviewFailed: true,
                                      canManageSupport: true,
                                      canViewAnalytics: true,
                                      canManageNotifications: false,
                                      canManageSettings: false,
                                      canManageAdmins: false
                                    });
                                  }
                                );
                              }}
                              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bb-surface-tint border bb-card-border bb-card-border-hover text-slate-700 dark:text-neutral-200 cursor-pointer"
                            >
                              Permissions
                            </button>

                            {!isSelf && (
                              <>
                                <button
                                  onClick={() => {
                                    requestSensitiveAction(
                                      `${admin.status === 'active' ? 'Suspend' : 'Reactivate'} admin ${admin.email}`,
                                      async () => handleToggleAdminStatus(admin, admin.status === 'active' ? 'suspended' : 'active')
                                    );
                                  }}
                                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                                    admin.status === 'active'
                                      ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900 border-rose-200 dark:border-rose-800/50'
                                      : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900 border-emerald-200 dark:border-emerald-800/50'
                                  }`}
                                >
                                  {admin.status === 'active' ? 'Suspend' : 'Reactivate'}
                                </button>

                                <button
                                  onClick={() => {
                                    requestSensitiveAction(
                                      `Delete administrator account ${admin.email}`,
                                      async () => handleDeleteAdmin(admin)
                                    );
                                  }}
                                  className="p-1.5 rounded-lg bb-surface-tint border bb-card-border hover:bg-rose-50 dark:hover:bg-rose-950 text-slate-500 dark:text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                                  title="Remove Administrator"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Pending Invitations Table */}
              <div className="rounded-2xl border bb-card-border bb-surface-card overflow-hidden shadow-xs">
                <div className="p-4 border-b bb-card-border">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                    Pending Administrator Invitations ({invitations.filter(i => i.status === 'pending').length})
                  </h3>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-neutral-800 text-xs">
                  {invitations.length === 0 ? (
                    <div className="p-6 text-center text-slate-500 dark:text-neutral-500 text-xs">
                      No administrator invitations currently on record.
                    </div>
                  ) : (
                    invitations.map(inv => (
                      <div key={inv.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-white font-mono">{inv.email}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bb-theme-soft-badge border font-bold uppercase">
                              {inv.role}
                            </span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase ${
                              inv.status === 'pending'
                                ? 'bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-400 border border-amber-200 dark:border-amber-800/40'
                                : inv.status === 'accepted'
                                ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40'
                                : 'bb-surface-tint border bb-card-border text-slate-500 dark:text-neutral-400'
                            }`}>
                              {inv.status}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-neutral-400 mt-1">
                            Invited by {inv.invitedBy} · Expires {new Date(inv.expiresAt).toLocaleString('en-GB')}
                          </div>
                        </div>

                        {inv.status === 'pending' && isSuperAdmin && (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => {
                                const link = `${window.location.origin}/#control-centre?invite=${inv.inviteCode}`;
                                navigator.clipboard?.writeText(link).catch(() => {});
                                showAdminToast('success', `Invitation link copied to clipboard.`);
                              }}
                              className="px-2.5 py-1 text-xs font-semibold rounded bb-surface-tint border bb-card-border bb-card-border-hover text-slate-700 dark:text-neutral-200 flex items-center gap-1 cursor-pointer"
                            >
                              <Copy className="w-3 h-3 bb-theme-text" />
                              <span>Copy Link</span>
                            </button>

                            <button
                              onClick={() => {
                                requestSensitiveAction(
                                  `Revoke invitation for ${inv.email}`,
                                  async () => handleRevokeInvitation(inv.id)
                                );
                              }}
                              className="px-2.5 py-1 text-xs font-bold rounded bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900 border border-rose-200 dark:border-rose-800/40 cursor-pointer"
                            >
                              Revoke
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Super Admin Customer-Login Purchase Access (Super Admin Only) */}
              {isSuperAdmin && (
                <div className="rounded-2xl border bb-card-border bb-surface-card overflow-hidden shadow-xs">
                  <div className="p-4 border-b bb-card-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Key className="w-4 h-4 bb-theme-text" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                          Super Admin Customer-Login Purchase Access
                        </h3>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-neutral-400 mt-1">
                        Only the Primary Super Admin and assigned Super Admin emails below can see and use the Admin Purchase Code option inside customer checkout (bypassing Paystack and Wallet).
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg border shrink-0 ${
                        superAdminPurchaseConfig?.adminPurchaseCodeConfigured
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50'
                          : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50'
                      }`}
                    >
                      {superAdminPurchaseConfig?.adminPurchaseCodeConfigured ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>ADMIN_PURCHASE_CODE Set in Env</span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Set ADMIN_PURCHASE_CODE in .env</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="p-4 space-y-4">
                    <form onSubmit={handleAddSuperAdminPurchaseEmail} className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="email"
                        required
                        value={newPurchaseEmailInput}
                        onChange={(e) => setNewPurchaseEmailInput(e.target.value)}
                        placeholder="Assign Super Admin email (e.g. partner@gmail.com)"
                        className="flex-1 px-3 py-2 text-xs rounded-xl bb-surface-tint border bb-card-border text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]/30"
                      />
                      <button
                        type="submit"
                        disabled={isUpdatingPurchaseEmails || !newPurchaseEmailInput.trim()}
                        className="px-4 py-2 text-xs font-bold rounded-xl bb-btn-cta disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>Assign Email</span>
                      </button>
                    </form>

                    <div className="space-y-2 text-xs">
                      <div className="p-3 rounded-xl bb-surface-tint border bb-card-border flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-slate-900 dark:text-white truncate">
                            {superAdminPurchaseConfig?.primarySuperAdminEmail || 'coverup812@gmail.com'}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-neutral-400">
                            Primary Super Admin (Always Authorized)
                          </div>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bb-theme-soft-badge border shrink-0">
                          PRIMARY
                        </span>
                      </div>

                      {(superAdminPurchaseConfig?.activeSuperAdminEmails || []).map((email) => (
                        <div
                          key={`active-super-${email}`}
                          className="p-3 rounded-xl bb-surface-tint border bb-card-border flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-slate-900 dark:text-white truncate">{email}</div>
                            <div className="text-[10px] text-slate-500 dark:text-neutral-400">
                              Active Super Admin Account
                            </div>
                          </div>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50 shrink-0">
                            SUPER ADMIN
                          </span>
                        </div>
                      ))}

                      {(superAdminPurchaseConfig?.assignedEmails || []).length === 0 ? (
                        <div className="p-3 rounded-xl border border-dashed bb-card-border text-[11px] text-slate-500 dark:text-neutral-400 text-center">
                          No additional Super Admin purchase emails assigned yet.
                        </div>
                      ) : (
                        (superAdminPurchaseConfig?.assignedEmails || []).map((email) => (
                          <div
                            key={`assigned-purchase-${email}`}
                            className="p-3 rounded-xl bb-surface-card border bb-card-border flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="font-mono font-bold text-slate-900 dark:text-white truncate">{email}</div>
                              <div className="text-[10px] text-slate-500 dark:text-neutral-400">
                                Assigned Super Admin Purchase Email (Customer Login Enabled)
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={isUpdatingPurchaseEmails}
                              onClick={() =>
                                requestSensitiveAction(
                                  `Remove Admin Purchase Code access for ${email}`,
                                  async () => handleRemoveSuperAdminPurchaseEmail(email)
                                )
                              }
                              className="px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900 border border-rose-200 dark:border-rose-800/50 inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

            </div>
          )}

          {/* VIEW 8: IMMUTABLE AUDIT LOGS (Section 11) */}
          {currentTab === 'audit' && (
            <div className="space-y-4">
              
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">Immutable Administrative Audit Trail</h2>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                    Append-only security records of every cancellation, price adjustment, permission change, and suspension.
                  </p>
                </div>

                <div className="text-xs text-slate-500 dark:text-neutral-400">
                  Total logged events: <strong className="text-slate-900 dark:text-white">{auditLogs.length}</strong>
                </div>
              </div>

              {/* Logs Table */}
              <div className="rounded-2xl border bb-card-border bb-surface-card overflow-hidden shadow-xs">
                <div className="divide-y divide-slate-100 dark:divide-neutral-800 text-xs">
                  {filteredAuditLogs.length === 0 ? (
                    <div className="p-8 text-center text-slate-500 dark:text-neutral-500 text-xs">
                      No audit log records match filter.
                    </div>
                  ) : (
                    filteredAuditLogs.map(log => (
                      <div key={log.id} className="p-4 space-y-2 hover:bg-black/[0.02] dark:hover:bg-neutral-800/30 transition-colors">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-[11px]">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold bb-theme-text px-2 py-0.5 rounded bb-surface-tint border bb-card-border">
                              {log.action}
                            </span>
                            <span className="text-slate-900 dark:text-white font-medium">by {log.adminEmail}</span>
                            <span className="text-slate-500 dark:text-neutral-500 font-mono text-[10px]">({log.adminRole})</span>
                          </div>
                          <span className="text-[10px] text-slate-500 dark:text-neutral-400 font-mono whitespace-nowrap">
                            {new Date(log.timestamp).toLocaleString('en-GB')}
                          </span>
                        </div>

                        {log.reason && (
                          <div className="text-[11px] text-slate-700 dark:text-neutral-300">
                            <strong>Reason:</strong> {log.reason}
                          </div>
                        )}

                        <div className="p-2.5 rounded-xl bb-surface-tint border bb-card-border font-mono text-[10px] text-slate-700 dark:text-neutral-300 overflow-x-auto">
                          {JSON.stringify(log.details, null, 2)}
                        </div>

                        {(log.beforeState || log.afterState) && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] font-mono">
                            {log.beforeState && (
                              <div className="p-2 rounded bb-surface-tint border bb-card-border text-slate-600 dark:text-neutral-400">
                                <span className="font-bold text-rose-600 dark:text-rose-400 block mb-0.5">Before State:</span>
                                {JSON.stringify(log.beforeState)}
                              </div>
                            )}
                            {log.afterState && (
                              <div className="p-2 rounded bb-surface-tint border bb-card-border text-slate-700 dark:text-neutral-300">
                                <span className="font-bold text-emerald-600 dark:text-emerald-400 block mb-0.5">After State:</span>
                                {JSON.stringify(log.afterState)}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

            </div>
          )}

          {/* VIEW 9: SUPPORT, HOSTING READINESS, PROMOS & SYSTEM GATEWAYS */}
          {currentTab === 'settings' && (
            <div className="max-w-4xl space-y-6">
              {settingsFeedback && (
                <div className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between ${
                  settingsFeedback.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                    : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
                }`}>
                  <span>{settingsFeedback.message}</span>
                  <button onClick={() => setSettingsFeedback(null)} className="cursor-pointer opacity-75 hover:opacity-100">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* 1. Pre-Launch Hosting Readiness Diagnostics */}
              <div className="p-6 rounded-2xl bb-surface-card border bb-card-border shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Server className="w-4 h-4 bb-theme-text" />
                      Pre-Launch Hosting Readiness &amp; Diagnostics
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                      Live server verification for Paystack keys, carrier dispatch API, persistent storage, and webhook wiring.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {systemHealth && (
                      <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase ${
                        systemHealth.status === 'ready'
                          ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                          : 'bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                      }`}>
                        {systemHealth.status === 'ready' ? 'Public Hosting Ready' : 'Attention Required'}
                      </span>
                    )}
                    <button
                      onClick={fetchAdminData}
                      className="px-3 py-1.5 text-xs font-bold rounded-lg bb-surface-tint border bb-card-border bb-card-border-hover text-slate-700 dark:text-neutral-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Re-check</span>
                    </button>
                  </div>
                </div>

                {systemHealth && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                      <div className="p-3 rounded-xl bb-surface-tint border bb-card-border">
                        <span className="text-[10px] uppercase text-slate-500 dark:text-neutral-500 font-bold block">Paystack Key Mode</span>
                        <span className={`font-mono font-bold mt-0.5 block ${
                          systemHealth.paystackMode === 'live' && systemHealth.paystackKeyMatch
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : systemHealth.paystackMode === 'test'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}>
                          {systemHealth.paystackMode.toUpperCase()} ({systemHealth.paystackKeyMatch ? 'Keys Match' : 'Check Key Pair'})
                        </span>
                      </div>
                      <div className="p-3 rounded-xl bb-surface-tint border bb-card-border">
                        <span className="text-[10px] uppercase text-slate-500 dark:text-neutral-500 font-bold block">DataSika API &amp; AI</span>
                        <span className="font-mono font-bold text-slate-800 dark:text-neutral-200 mt-0.5 block">
                          DataSika: {(systemHealth.datasikaConfigured ?? systemHealth.datamartConfigured) ? 'ON' : 'OFF'} · AI: {systemHealth.geminiConfigured ? 'ON' : 'RULES'}
                        </span>
                      </div>
                      <div className="p-3 rounded-xl bb-surface-tint border bb-card-border">
                        <span className="text-[10px] uppercase text-slate-500 dark:text-neutral-500 font-bold block">Persistence (DATA_DIR)</span>
                        <span className={`font-mono font-bold mt-0.5 block truncate ${
                          systemHealth.dataDirWritable ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                        }`} title={systemHealth.dataDirPath}>
                          {systemHealth.dataDirWritable ? 'WRITABLE' : 'READ-ONLY'} · {systemHealth.isPersistentCustomDataDir ? 'Custom Vol' : 'App Dir'}
                        </span>
                      </div>
                      <div className="p-3 rounded-xl bb-surface-tint border bb-card-border">
                        <span className="text-[10px] uppercase text-slate-500 dark:text-neutral-500 font-bold block">Firestore Cloud DB</span>
                        <span
                          className={`font-mono font-bold mt-0.5 block truncate ${
                            (systemHealth as any).firestoreAdminConnected ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                          }`}
                          title={String((systemHealth as any).firestoreInitError || '')}
                        >
                          {(systemHealth as any).firestoreAdminConnected ? 'CONNECTED' : 'LOCAL FALLBACK'} · {systemHealth.firebaseProjectId}
                        </span>
                      </div>
                      <div className="p-3 rounded-xl bb-surface-tint border bb-card-border">
                        <span className="text-[10px] uppercase text-slate-500 dark:text-neutral-500 font-bold block">Security Secrets</span>
                        <span className="font-mono font-bold text-slate-800 dark:text-neutral-200 mt-0.5 block">
                          Session: {systemHealth.sessionSecretConfigured ? 'Set' : 'Derived'} · AccessKey: {systemHealth.adminAccessKeyConfigured ? 'Set' : 'Missing'}
                        </span>
                      </div>
                      <div className="p-3 rounded-xl bb-surface-tint border bb-card-border sm:col-span-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[10px] uppercase text-slate-500 dark:text-neutral-500 font-bold block">Paystack Live Webhook URL</span>
                          <span className="font-mono text-xs bb-theme-text font-semibold truncate block">{systemHealth.webhookUrl}</span>
                        </div>
                        <button
                          onClick={() => {
                            navigator.clipboard?.writeText(systemHealth.webhookUrl);
                            setCopiedWebhook(true);
                            setTimeout(() => setCopiedWebhook(false), 2000);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bb-surface-card border bb-card-border bb-card-border-hover text-xs font-bold text-slate-800 dark:text-white shrink-0 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5 bb-theme-text" />
                          <span>{copiedWebhook ? 'Copied!' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>

                    {systemHealth.warnings.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 space-y-1.5 text-xs text-amber-900 dark:text-amber-200">
                        <div className="font-bold flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>Pre-Launch Checklist Warnings ({systemHealth.warnings.length})</span>
                        </div>
                        <ul className="list-disc pl-5 space-y-1 text-[11px]">
                          {systemHealth.warnings.map((w, i) => (
                            <li key={i}>{w}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* 2. Storefront Maintenance Mode */}
              <div className="p-6 rounded-2xl bb-surface-card border bb-card-border shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Wrench className="w-4 h-4 bb-theme-text" />
                      Storefront Maintenance Mode
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                      Pause new customer checkouts cleanly during carrier outages or major updates while keeping tracking online.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleMaintenance(!systemConfig?.maintenanceMode)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                      systemConfig?.maintenanceMode
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bb-btn-cta'
                    }`}
                  >
                    {systemConfig?.maintenanceMode ? 'Disable Maintenance (Go Live)' : 'Enable Maintenance Mode'}
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={maintenanceMsgInput}
                    onChange={(e) => setMaintenanceMsgInput(e.target.value)}
                    placeholder="Optional notice displayed to storefront visitors..."
                    className="flex-1 px-3 py-2 text-xs rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  />
                  <button
                    type="button"
                    onClick={() => handleToggleMaintenance(Boolean(systemConfig?.maintenanceMode))}
                    className="px-4 py-2 rounded-xl bb-surface-tint border bb-card-border bb-card-border-hover text-xs font-bold text-slate-800 dark:text-white cursor-pointer shrink-0"
                  >
                    Save Banner Text
                  </button>
                </div>
              </div>

              {/* 3. Promo Codes & Storefront Promo Visibility Manager */}
              <div className="p-6 rounded-2xl bb-surface-card border bb-card-border shadow-xs space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b bb-card-border">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Tag className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Promo Codes &amp; Storefront Discounts ({promoCodes.length})</span>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                          systemConfig?.promosVisible
                            ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60'
                            : 'bb-surface-tint border bb-card-border text-slate-500 dark:text-neutral-400'
                        }`}
                      >
                        {systemConfig?.promosVisible ? 'Shown on Storefront' : 'Hidden on Storefront'}
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                      Show or hide promo offers &amp; checkout promo entry on the storefront, set discounts, change codes, or expire old ones.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleTogglePromoVisibility(!systemConfig?.promosVisible)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors inline-flex items-center gap-2 ${
                      systemConfig?.promosVisible
                        ? 'bb-surface-tint border bb-card-border bb-card-border-hover bb-theme-text'
                        : 'bb-btn-cta'
                    }`}
                  >
                    {systemConfig?.promosVisible ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Hide Promo on Storefront</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Show Promo on Storefront</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Optional Promo Banner Headline */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={promoBannerHeadlineInput}
                    onChange={(e) => setPromoBannerHeadlineInput(e.target.value)}
                    placeholder="Optional storefront promo headline (e.g. Weekend Flash Promo Active)..."
                    className="flex-1 px-3 py-2 text-xs rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  />
                  <button
                    type="button"
                    onClick={() => handleTogglePromoVisibility(Boolean(systemConfig?.promosVisible))}
                    className="px-4 py-2 rounded-xl bb-surface-tint border bb-card-border bb-card-border-hover text-xs font-bold text-slate-800 dark:text-white cursor-pointer shrink-0"
                  >
                    Save Headline
                  </button>
                </div>

                {/* Create New Promo Form */}
                <form onSubmit={handleCreatePromoCode} className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
                    <input
                      type="text"
                      required
                      value={promoFormCode}
                      onChange={(e) => setPromoFormCode(e.target.value.toUpperCase())}
                      placeholder="CODE (e.g. SAVE10)"
                      className="sm:col-span-2 px-3 py-2 text-xs rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                    />
                    <select
                      value={promoFormType}
                      onChange={(e) => setPromoFormType(e.target.value as 'percent' | 'fixed')}
                      className="px-3 py-2 text-xs rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                    >
                      <option value="percent">% Off</option>
                      <option value="fixed">GH₵ Off</option>
                    </select>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={promoFormValue}
                      onChange={(e) => setPromoFormValue(e.target.value)}
                      placeholder="Discount Value"
                      className="px-3 py-2 text-xs rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={promoFormMinOrder}
                      onChange={(e) => setPromoFormMinOrder(e.target.value)}
                      placeholder="Min GH₵ (opt)"
                      className="px-3 py-2 text-xs rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bb-btn-cta text-xs font-bold cursor-pointer"
                    >
                      Add Promo
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
                    <input
                      type="text"
                      value={promoFormDesc}
                      onChange={(e) => setPromoFormDesc(e.target.value)}
                      placeholder="Optional note (e.g. Weekend data discount)"
                      className="px-3 py-2 text-xs rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                    />
                    <input
                      type="datetime-local"
                      value={promoFormExpiresAt}
                      onChange={(e) => setPromoFormExpiresAt(e.target.value)}
                      title="Optional expiration date & time"
                      className="px-3 py-2 text-xs rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                    />
                    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-neutral-300 cursor-pointer px-1">
                      <input
                        type="checkbox"
                        checked={promoExpireExisting}
                        onChange={(e) => setPromoExpireExisting(e.target.checked)}
                        className="rounded border-slate-300 dark:border-neutral-700 accent-[var(--bb-600)]"
                      />
                      <span>Auto-expire older active promo codes</span>
                    </label>
                  </div>
                </form>

                {promoCodes.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-neutral-500">No promo codes created yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-neutral-800 rounded-xl border bb-card-border bb-surface-tint overflow-hidden text-xs">
                    {promoCodes.map(promo => {
                      const isExpiredByTime = Boolean(promo.expiresAt && new Date(promo.expiresAt).getTime() <= Date.now());
                      const isEditing = editingPromoId === promo.id;

                      return (
                        <div key={promo.id} className="p-3 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span className="font-mono font-bold bb-theme-text">{promo.code}</span>
                              <span className="text-slate-800 dark:text-neutral-200 font-semibold">
                                {promo.discountType === 'percent' ? `${promo.discountValue}% off` : `GH₵ ${promo.discountValue.toFixed(2)} off`}
                              </span>
                              <span className="text-slate-500 dark:text-neutral-500 text-[11px]">
                                Used: {promo.usedCount}{promo.maxUses ? `/${promo.maxUses}` : ''}
                                {promo.minOrderGhs ? ` · Min GH₵ ${promo.minOrderGhs.toFixed(2)}` : ''}
                                {promo.expiresAt
                                  ? ` · ${isExpiredByTime ? 'Expired' : 'Expires'}: ${new Date(promo.expiresAt).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}`
                                  : ''}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => (isEditing ? setEditingPromoId(null) : handleStartEditPromo(promo))}
                                className="px-2.5 py-1 rounded text-[11px] font-bold bb-surface-card border bb-card-border bb-card-border-hover bb-theme-text cursor-pointer inline-flex items-center gap-1"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>{isEditing ? 'Close' : 'Edit'}</span>
                              </button>

                              {!isExpiredByTime && promo.active && (
                                <button
                                  type="button"
                                  onClick={() => handleExpirePromo(promo.id)}
                                  className="px-2.5 py-1 rounded text-[11px] font-bold bg-amber-50 dark:bg-amber-950/70 hover:bg-amber-100 dark:hover:bg-amber-900 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50 cursor-pointer inline-flex items-center gap-1"
                                  title="Expire this promo code immediately"
                                >
                                  <Clock className="w-3 h-3" />
                                  <span>Expire</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleTogglePromo(promo.id)}
                                className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                                  promo.active && !isExpiredByTime
                                    ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50'
                                    : isExpiredByTime
                                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/50'
                                    : 'bb-surface-card border bb-card-border text-slate-500 dark:text-neutral-400'
                                }`}
                              >
                                {isExpiredByTime ? 'Expired (Reactivate)' : promo.active ? 'Active' : 'Paused'}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDeletePromo(promo.id)}
                                className="p-1.5 rounded bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900 text-rose-600 dark:text-rose-400 cursor-pointer"
                                title="Delete Promo Code"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {isEditing && (
                            <div className="pt-2 border-t bb-card-border grid grid-cols-1 sm:grid-cols-6 gap-2 items-center">
                              <input
                                type="text"
                                value={editPromoCode}
                                onChange={(e) => setEditPromoCode(e.target.value.toUpperCase())}
                                placeholder="CODE"
                                className="px-2.5 py-1.5 rounded-lg border bb-card-border bb-surface-card text-slate-900 dark:text-white font-mono uppercase text-xs"
                              />
                              <select
                                value={editPromoType}
                                onChange={(e) => setEditPromoType(e.target.value as 'percent' | 'fixed')}
                                className="px-2.5 py-1.5 rounded-lg border bb-card-border bb-surface-card text-slate-900 dark:text-white text-xs"
                              >
                                <option value="percent">% Off</option>
                                <option value="fixed">GH₵ Off</option>
                              </select>
                              <input
                                type="number"
                                step="0.01"
                                value={editPromoValue}
                                onChange={(e) => setEditPromoValue(e.target.value)}
                                placeholder="Value"
                                className="px-2.5 py-1.5 rounded-lg border bb-card-border bb-surface-card text-slate-900 dark:text-white text-xs"
                              />
                              <input
                                type="number"
                                step="0.01"
                                value={editPromoMinOrder}
                                onChange={(e) => setEditPromoMinOrder(e.target.value)}
                                placeholder="Min GH₵"
                                className="px-2.5 py-1.5 rounded-lg border bb-card-border bb-surface-card text-slate-900 dark:text-white text-xs"
                              />
                              <input
                                type="datetime-local"
                                value={editPromoExpiresAt}
                                onChange={(e) => setEditPromoExpiresAt(e.target.value)}
                                className="px-2.5 py-1.5 rounded-lg border bb-card-border bb-surface-card text-slate-900 dark:text-white text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveEditPromo(promo.id)}
                                className="px-3 py-1.5 rounded-lg bb-btn-cta font-bold text-xs cursor-pointer inline-flex items-center justify-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Save</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 4. WhatsApp Support Number & System Backup */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="p-6 rounded-2xl bb-surface-card border bb-card-border shadow-xs space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <PhoneCall className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      Customer Support WhatsApp
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1">
                      Primary WhatsApp number shown to customers. Super Admins can update below.
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bb-surface-tint border bb-card-border">
                    <span className="text-[10px] text-slate-500 dark:text-neutral-400 uppercase font-bold block">Active Number</span>
                    <span className="text-sm font-black text-slate-900 dark:text-white font-mono">
                      {systemConfig?.whatsappSupportNumber || '+233598812715'}
                    </span>
                  </div>

                  {isSuperAdmin && (
                    <form onSubmit={handleUpdateSupportNumber} className="flex gap-2">
                      <input
                        type="text"
                        value={supportNumInput}
                        onChange={(e) => setSupportNumInput(e.target.value)}
                        placeholder="+233598812715"
                        className="flex-1 px-3 py-2 text-xs rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                      />
                      <button
                        type="submit"
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Update
                      </button>
                    </form>
                  )}
                </div>

                <div className="p-6 rounded-2xl bb-surface-card border bb-card-border shadow-xs space-y-4 flex flex-col justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Database className="w-4 h-4 bb-theme-text" />
                      System Snapshot Backup
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1">
                      Download a portable JSON backup of orders, transactions, customers, promos, products, tickets, and audit logs before upgrades.
                    </p>
                  </div>

                  {isSuperAdmin ? (
                    <button
                      type="button"
                      onClick={handleDownloadSystemBackup}
                      className="w-full py-2.5 px-4 rounded-xl bb-btn-cta text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download Full JSON Backup</span>
                    </button>
                  ) : (
                    <p className="text-[11px] text-slate-500 dark:text-neutral-500">Super Admin role required to download full system backups.</p>
                  )}
                </div>
              </div>

              {/* 5. Shareable Gift Vouchers */}
              <div className="p-6 rounded-2xl bb-surface-card border bb-card-border shadow-xs space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b bb-card-border">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Gift className="w-4 h-4 bb-theme-text" />
                      <span>Shareable Data Gift Vouchers</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                      Mint giveaway gift vouchers redeemable into customer wallets across main or agent stores.
                    </p>
                  </div>
                </div>

                {voucherStats && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bb-surface-tint border bb-card-border">
                      <span className="text-[10px] uppercase text-slate-500 dark:text-neutral-500 font-bold block">Active Gift Vouchers</span>
                      <span className="text-base font-black font-mono bb-theme-text mt-0.5 block">
                        {voucherStats.activeCount} · GH₵ {voucherStats.activeValueGhs.toFixed(2)}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bb-surface-tint border bb-card-border">
                      <span className="text-[10px] uppercase text-slate-500 dark:text-neutral-500 font-bold block">Claimed Vouchers</span>
                      <span className="text-base font-black font-mono text-emerald-600 dark:text-emerald-400 mt-0.5 block">
                        {voucherStats.redeemedCount} · GH₵ {voucherStats.redeemedValueGhs.toFixed(2)}
                      </span>
                    </div>
                  </div>
                )}

                <form onSubmit={handleAdminMintVoucher} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
                  <input
                    type="number"
                    min="1"
                    max="10000"
                    step="0.5"
                    required
                    value={voucherMintAmount}
                    onChange={(e) => setVoucherMintAmount(e.target.value)}
                    placeholder="Amount GH₵"
                    className="px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  />
                  <select
                    value={voucherMintAgentSlug}
                    onChange={(e) => setVoucherMintAgentSlug(e.target.value)}
                    className="px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  >
                    <option value="">Main Storefront (BBGIFT-)</option>
                    {agentSitesList.map(site => (
                      <option key={site.id} value={site.slug}>
                        Agent: {site.storeName} (GIFT-)
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={voucherMintRecipient}
                    onChange={(e) => setVoucherMintRecipient(e.target.value)}
                    placeholder="Recipient label (opt)"
                    className="px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  />
                  <input
                    type="text"
                    value={voucherMintNote}
                    onChange={(e) => setVoucherMintNote(e.target.value)}
                    placeholder="Note / giveaway tag"
                    className="px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  />
                  <button
                    type="submit"
                    disabled={isMintingVoucher}
                    className="px-3.5 py-2 rounded-xl bb-btn-cta font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    {isMintingVoucher ? 'Minting...' : 'Mint Voucher'}
                  </button>
                </form>

                {giftVouchersList.length > 0 && (
                  <div className="rounded-xl border bb-card-border overflow-x-auto max-h-64 overflow-y-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b bb-card-border bb-surface-tint text-slate-500 dark:text-neutral-400 uppercase text-[10px]">
                          <th className="py-2.5 px-3">Code</th>
                          <th className="py-2.5 px-3 text-right">Amount</th>
                          <th className="py-2.5 px-3">Origin / Scope</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-neutral-800">
                        {giftVouchersList.slice(0, 30).map((v) => (
                          <tr key={v.id} className="hover:bg-black/[0.02] dark:hover:bg-neutral-800/30">
                            <td className="py-2 px-3 font-mono font-bold bb-theme-text">{v.code}</td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                              GH₵ {v.amountGhs.toFixed(2)}
                            </td>
                            <td className="py-2 px-3 text-slate-700 dark:text-neutral-300">
                              <span className="capitalize">{v.issuerType}</span>
                              {v.agentSlug ? ` · /agent/${v.agentSlug}` : ' · Main'}
                              {v.claimedByEmail ? ` · Claimed by ${v.claimedByEmail}` : v.recipientHint ? ` · For ${v.recipientHint}` : ''}
                            </td>
                            <td className="py-2 px-3">
                              <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                                v.status === 'active'
                                  ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40'
                                  : v.status === 'claimed'
                                  ? 'bb-theme-soft-badge border'
                                  : 'bb-surface-tint border bb-card-border text-slate-500 dark:text-neutral-400'
                              }`}>
                                {v.status}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right space-x-1.5 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(v.code);
                                  showAdminToast('success', `Copied code ${v.code}`);
                                }}
                                className="px-2 py-1 rounded bb-surface-tint border bb-card-border bb-card-border-hover text-slate-700 dark:text-neutral-200 text-[10px] font-bold cursor-pointer"
                              >
                                Copy
                              </button>
                              {v.status === 'active' && (
                                <button
                                  type="button"
                                  onClick={() => handleAdminRevokeVoucher(v)}
                                  className="px-2 py-1 rounded bg-rose-50 dark:bg-rose-950/70 hover:bg-rose-100 dark:hover:bg-rose-900 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/40 text-[10px] font-bold cursor-pointer"
                                >
                                  Revoke
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* 6. About & Founder Page Content Editor */}
              {founderForm && (
                <form
                  onSubmit={handleSaveFounderContent}
                  className="p-6 rounded-2xl bb-surface-card border bb-card-border shadow-xs space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b bb-card-border">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <BookOpen className="w-4 h-4 bb-theme-text" />
                        <span>About &amp; Founder Page Content</span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                        Customize everything visitors see on the public About &amp; Founder page, including story, mission, and milestones.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href="/about"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg border bb-card-border bb-surface-tint bb-card-border-hover text-slate-800 dark:text-neutral-200 text-[11px] font-bold inline-flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5 bb-theme-text" />
                        <span>Preview Page</span>
                      </a>
                      <button
                        type="button"
                        disabled={isSavingFounder}
                        onClick={handleResetFounderContent}
                        className="px-3 py-1.5 rounded-lg border bb-card-border bb-surface-tint bb-card-border-hover text-slate-700 dark:text-neutral-300 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Defaults</span>
                      </button>
                    </div>
                  </div>

                  {/* Identity & Hero Fields */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-neutral-400 mb-1">Founder Full Name</label>
                      <input
                        type="text"
                        value={founderForm.founderName}
                        onChange={(e) => setFounderForm({ ...founderForm, founderName: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-neutral-400 mb-1">Alias / Tag</label>
                      <input
                        type="text"
                        value={founderForm.alias}
                        onChange={(e) => setFounderForm({ ...founderForm, alias: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-neutral-400 mb-1">Role / Title</label>
                      <input
                        type="text"
                        value={founderForm.roleTitle}
                        onChange={(e) => setFounderForm({ ...founderForm, roleTitle: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-neutral-400 mb-1">Hero Headline</label>
                      <input
                        type="text"
                        value={founderForm.heroHeadline}
                        onChange={(e) => setFounderForm({ ...founderForm, heroHeadline: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-neutral-400 mb-1">Hero Quote Callout</label>
                      <input
                        type="text"
                        value={founderForm.heroQuote}
                        onChange={(e) => setFounderForm({ ...founderForm, heroQuote: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                      />
                    </div>
                  </div>

                  <div className="text-xs">
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-neutral-400 mb-1">Hero Subheadline</label>
                    <input
                      type="text"
                      value={founderForm.heroSubheadline}
                      onChange={(e) => setFounderForm({ ...founderForm, heroSubheadline: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                    />
                  </div>

                  {/* About BundleBay + Story */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t bb-card-border text-xs">
                    <div className="space-y-2.5">
                      <div>
                        <label className="block text-[11px] font-bold bb-theme-text mb-1">About BundleBay Heading</label>
                        <input
                          type="text"
                          value={founderForm.aboutBundleBayTitle}
                          onChange={(e) => setFounderForm({ ...founderForm, aboutBundleBayTitle: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-neutral-400 mb-1">About BundleBay Overview</label>
                        <textarea
                          rows={4}
                          value={founderForm.aboutBundleBayBody}
                          onChange={(e) => setFounderForm({ ...founderForm, aboutBundleBayBody: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white resize-y focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                        />
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div>
                        <label className="block text-[11px] font-bold bb-theme-text mb-1">Founder Story Heading</label>
                        <input
                          type="text"
                          value={founderForm.storyTitle}
                          onChange={(e) => setFounderForm({ ...founderForm, storyTitle: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-neutral-400 mb-1">Story Paragraph 1</label>
                        <textarea
                          rows={2}
                          value={founderForm.storyBody1}
                          onChange={(e) => setFounderForm({ ...founderForm, storyBody1: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white resize-y focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-neutral-400 mb-1">Story Paragraph 2</label>
                        <textarea
                          rows={2}
                          value={founderForm.storyBody2}
                          onChange={(e) => setFounderForm({ ...founderForm, storyBody2: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white resize-y focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Mindset & Mission */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t bb-card-border text-xs">
                    <div className="space-y-2">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-neutral-400">Builder Mindset Title</label>
                      <input
                        type="text"
                        value={founderForm.mindsetTitle}
                        onChange={(e) => setFounderForm({ ...founderForm, mindsetTitle: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                      />
                      <textarea
                        rows={3}
                        value={founderForm.mindsetBody}
                        onChange={(e) => setFounderForm({ ...founderForm, mindsetBody: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white resize-y focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-neutral-400">Current Mission Title</label>
                      <input
                        type="text"
                        value={founderForm.missionTitle}
                        onChange={(e) => setFounderForm({ ...founderForm, missionTitle: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                      />
                      <textarea
                        rows={3}
                        value={founderForm.missionBody}
                        onChange={(e) => setFounderForm({ ...founderForm, missionBody: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white resize-y focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                      />
                    </div>
                  </div>

                  {/* Editable Milestones */}
                  <div className="pt-2 border-t bb-card-border space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-neutral-400">
                        Journey Milestones ({founderForm.milestones.length})
                      </span>
                      {founderForm.milestones.length < 10 && (
                        <button
                          type="button"
                          onClick={() =>
                            setFounderForm({
                              ...founderForm,
                              milestones: [
                                ...founderForm.milestones,
                                {
                                  phase: `Phase 0${founderForm.milestones.length + 1} · Next Chapter`,
                                  title: 'New Milestone',
                                  description: ''
                                }
                              ]
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bb-surface-tint border bb-card-border bb-card-border-hover bb-theme-text text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <PlusCircle className="w-3.5 h-3.5" />
                          <span>Add Milestone</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {founderForm.milestones.map((ms, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-xl bb-surface-tint border bb-card-border space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <input
                              type="text"
                              value={ms.phase}
                              onChange={(e) => {
                                const next = [...founderForm.milestones];
                                next[idx] = { ...next[idx], phase: e.target.value };
                                setFounderForm({ ...founderForm, milestones: next });
                              }}
                              placeholder="Phase label"
                              className="flex-1 px-2.5 py-1.5 rounded-lg border bb-card-border bb-surface-card bb-theme-text font-semibold text-[11px]"
                            />
                            {founderForm.milestones.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = founderForm.milestones.filter((_, i) => i !== idx);
                                  setFounderForm({ ...founderForm, milestones: next });
                                }}
                                title="Remove milestone"
                                className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            value={ms.title}
                            onChange={(e) => {
                              const next = [...founderForm.milestones];
                              next[idx] = { ...next[idx], title: e.target.value };
                              setFounderForm({ ...founderForm, milestones: next });
                            }}
                            placeholder="Milestone title"
                            className="w-full px-2.5 py-1.5 rounded-lg border bb-card-border bb-surface-card text-slate-900 dark:text-white font-bold text-xs"
                          />
                          <textarea
                            rows={2}
                            value={ms.description}
                            onChange={(e) => {
                              const next = [...founderForm.milestones];
                              next[idx] = { ...next[idx], description: e.target.value };
                              setFounderForm({ ...founderForm, milestones: next });
                            }}
                            placeholder="Milestone description"
                            className="w-full px-2.5 py-1.5 rounded-lg border bb-card-border bb-surface-card text-slate-700 dark:text-neutral-300 text-xs resize-y"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Closing Founder Note & Submit */}
                  <div className="pt-2 border-t bb-card-border space-y-3 text-xs">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-neutral-400 mb-1">Closing Founder Note / Quote</label>
                      <textarea
                        rows={2}
                        value={founderForm.founderNote}
                        onChange={(e) => setFounderForm({ ...founderForm, founderNote: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white resize-y focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[11px] text-slate-500 dark:text-neutral-500">
                        {founderForm.updatedAt
                          ? `Last saved ${new Date(founderForm.updatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`
                          : 'Changes appear immediately on the public About & Founder page.'}
                      </span>
                      <button
                        type="submit"
                        disabled={isSavingFounder || !(isSuperAdmin || hasPermission('canManageSettings'))}
                        className="px-4 py-2.5 rounded-xl bb-btn-cta font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Save className="w-4 h-4" />
                        <span>{isSavingFounder ? 'Saving Changes...' : 'Save About & Founder Page'}</span>
                      </button>
                    </div>
                  </div>
                </form>
              )}

            </div>
          )}

          {/* VIEW 8: ADMIN SUPPORT TICKETS DESK (V4) */}
          {currentTab === 'tickets' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">Customer Support Tickets</h2>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                    Respond to customer tickets, change ticket status, inspect linked orders, and leave private admin-only internal notes.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={ticketSearch}
                    onChange={(e) => setTicketSearch(e.target.value)}
                    placeholder="Search ticket ID, email, subject..."
                    className="px-3 py-1.5 text-xs rounded-xl border bb-card-border bb-surface-card text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  />
                  <select
                    value={ticketStatusFilter}
                    onChange={(e) => setTicketStatusFilter(e.target.value as any)}
                    className="px-3 py-1.5 text-xs rounded-xl border bb-card-border bb-surface-card text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="Open">Open</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Awaiting Customer">Awaiting Customer</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Tickets Queue */}
                <div className="lg:col-span-5 space-y-2 max-h-[600px] overflow-y-auto">
                  {tickets
                    .filter(t => (ticketStatusFilter === 'ALL' || t.status === ticketStatusFilter))
                    .filter(t => {
                      if (!ticketSearch.trim()) return true;
                      const q = ticketSearch.toLowerCase();
                      return (
                        t.id.toLowerCase().includes(q) ||
                        t.userEmail.toLowerCase().includes(q) ||
                        t.subject.toLowerCase().includes(q) ||
                        (t.orderReference || '').toLowerCase().includes(q)
                      );
                    })
                    .map(t => (
                      <button
                        key={t.id}
                        onClick={() => setSelectedTicketId(t.id)}
                        className={`w-full text-left p-4 rounded-2xl border transition-colors cursor-pointer ${
                          selectedTicketId === t.id
                            ? 'bb-nav-active shadow-xs'
                            : 'bb-surface-card bb-card-border bb-card-border-hover'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-mono font-bold bb-theme-text">{t.id}</span>
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bb-surface-tint border bb-card-border text-slate-700 dark:text-neutral-200">
                            {t.status}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">{t.subject}</p>
                        <p className="text-[11px] text-slate-500 dark:text-neutral-400 mt-1">
                          {t.userEmail} · {t.category}
                        </p>
                      </button>
                    ))}
                  {tickets.length === 0 && (
                    <div className="p-8 rounded-2xl bb-surface-card border bb-card-border text-center text-xs text-slate-500 dark:text-neutral-500">
                      No support tickets submitted yet.
                    </div>
                  )}
                </div>

                {/* Selected Ticket Workspace */}
                <div className="lg:col-span-7">
                  {(() => {
                    const active = tickets.find(t => t.id === selectedTicketId) || tickets[0];
                    if (!active) {
                      return (
                        <div className="p-10 rounded-2xl bb-surface-card border bb-card-border text-center text-xs text-slate-500 dark:text-neutral-500">
                          Select a ticket from the queue to review and respond.
                        </div>
                      );
                    }
                    return (
                      <div className="p-6 rounded-2xl bb-surface-card border bb-card-border shadow-xs space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b bb-card-border">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold bb-theme-text">{active.id}</span>
                              <span className="text-[11px] text-slate-500 dark:text-neutral-400">{active.category}</span>
                            </div>
                            <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">{active.subject}</h3>
                            <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                              Customer: {active.customerName} ({active.userEmail})
                            </p>
                          </div>

                          <select
                            value={active.status}
                            onChange={(e) => handleAdminTicketStatusChange(active.id, e.target.value as TicketStatus)}
                            className="px-3 py-1.5 text-xs font-bold rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                          >
                            <option value="Open">Open</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Awaiting Customer">Awaiting Customer</option>
                            <option value="Resolved">Resolved</option>
                            <option value="Closed">Closed</option>
                          </select>
                        </div>

                        {active.linkedOrder && (
                          <div className="p-3 rounded-xl bb-surface-tint border bb-card-border text-xs flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-bold bb-theme-text">Linked Order {active.linkedOrder.id}: </span>
                              <span className="text-slate-700 dark:text-neutral-200">
                                {active.linkedOrder.bundleName} · {active.linkedOrder.recipientPhone} · GH₵ {active.linkedOrder.priceGhs.toFixed(2)}
                              </span>
                            </div>
                            <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40">
                              {active.linkedOrder.lifecycleStatus}
                            </span>
                          </div>
                        )}

                        {/* Public Message Thread */}
                        <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                          {active.messages.map(m => (
                            <div
                              key={m.id}
                              className={`p-3 rounded-xl text-xs ${
                                m.senderRole === 'admin'
                                  ? 'bb-theme-soft-badge border ml-6'
                                  : 'bb-surface-tint border bb-card-border text-slate-800 dark:text-neutral-200 mr-6'
                              }`}
                            >
                              <div className="flex justify-between text-[10px] opacity-75 mb-1">
                                <span className="font-bold">{m.senderName} ({m.senderRole})</span>
                                <span>{new Date(m.createdAt).toLocaleString()}</span>
                              </div>
                              <p className="whitespace-pre-wrap">{m.body}</p>
                            </div>
                          ))}
                        </div>

                        {/* Reply Box */}
                        <div className="space-y-2 pt-2 border-t bb-card-border">
                          <label className="block text-[11px] font-bold text-slate-700 dark:text-neutral-300">
                            Public Reply to Customer
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={adminReplyInput}
                              onChange={(e) => setAdminReplyInput(e.target.value)}
                              placeholder="Type reply visible to customer..."
                              className="flex-1 px-3 py-2 text-xs rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                            />
                            <button
                              onClick={() => handleAdminTicketReply(active.id, 'Awaiting Customer')}
                              className="px-4 py-2 rounded-xl bb-btn-cta text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>Send Reply</span>
                            </button>
                          </div>
                        </div>

                        {/* Admin-Only Private Internal Notes */}
                        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 space-y-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400 block">
                            Admin-Only Internal Notes (Hidden from Customer)
                          </span>
                          {(active.internalNotes || []).map((note: any) => (
                            <div key={note.id} className="p-2 rounded bb-surface-card border bb-card-border text-[11px] text-amber-950 dark:text-amber-100">
                              <span className="font-bold">{note.senderName}: </span>
                              {note.body}
                            </div>
                          ))}
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={internalNoteInput}
                              onChange={(e) => setInternalNoteInput(e.target.value)}
                              placeholder="Add private staff investigation note..."
                              className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-amber-300 dark:border-amber-800/50 bb-surface-card text-slate-900 dark:text-white"
                            />
                            <button
                              onClick={() => handleAdminInternalNote(active.id)}
                              className="px-3 py-1.5 rounded-lg bb-btn-cta text-xs font-bold cursor-pointer"
                            >
                              Add Note
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* VIEW 9: ADMIN PRICE ALERTS MONITOR (V4) */}
          {currentTab === 'price_alerts' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">Price Alerts Scheduler & Monitor</h2>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                    Server scheduler runs every {priceMonitorTelemetry?.intervalSeconds || 60}s and triggers immediately when bundle prices drop.
                  </p>
                </div>

                <button
                  onClick={handleManualPriceAlertCheck}
                  className="px-4 py-2 rounded-xl bb-btn-cta text-xs font-bold cursor-pointer inline-flex items-center gap-2"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Run Immediate Alert Check</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div className="p-4 rounded-xl bb-surface-card border bb-card-border shadow-xs">
                  <span className="text-slate-500 dark:text-neutral-400">Active Alerts</span>
                  <div className="text-xl font-black bb-theme-text mt-1">
                    {priceAlertsList.filter(a => a.status === 'active').length}
                  </div>
                </div>
                <div className="p-4 rounded-xl bb-surface-card border bb-card-border shadow-xs">
                  <span className="text-slate-500 dark:text-neutral-400">Triggered Alerts</span>
                  <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                    {priceAlertsList.filter(a => a.status === 'triggered').length}
                  </div>
                </div>
                <div className="p-4 rounded-xl bb-surface-card border bb-card-border shadow-xs">
                  <span className="text-slate-500 dark:text-neutral-400">Monitor Runs</span>
                  <div className="text-xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                    {priceMonitorTelemetry?.totalRuns ?? 0}
                  </div>
                </div>
                <div className="p-4 rounded-xl bb-surface-card border bb-card-border shadow-xs">
                  <span className="text-slate-500 dark:text-neutral-400">Last Check Time</span>
                  <div className="text-xs font-mono font-bold text-slate-800 dark:text-neutral-200 mt-2">
                    {priceMonitorTelemetry?.lastRunAt
                      ? new Date(priceMonitorTelemetry.lastRunAt).toLocaleTimeString()
                      : 'Active'}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border bb-card-border bb-surface-card shadow-xs overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b bb-card-border bb-surface-tint text-slate-500 dark:text-neutral-400 text-[10px] uppercase">
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Bundle</th>
                      <th className="py-3 px-4 text-right">Target Price</th>
                      <th className="py-3 px-4 text-right">Live Price</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Last Checked</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-neutral-800">
                    {priceAlertsList.map(a => (
                      <tr key={a.id} className="hover:bg-black/[0.02] dark:hover:bg-neutral-800/30">
                        <td className="py-3 px-4 font-mono text-slate-700 dark:text-neutral-300">{a.userEmail}</td>
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{a.bundleName}</td>
                        <td className="py-3 px-4 text-right font-mono bb-theme-text font-semibold">GH₵ {a.targetPriceGhs.toFixed(2)}</td>
                        <td className="py-3 px-4 text-right font-mono text-slate-900 dark:text-white">GH₵ {Number(a.currentPriceGhs ?? a.currentPriceAtCreation ?? 0).toFixed(2)}</td>
                        <td className="py-3 px-4 uppercase text-[10px] font-bold text-slate-700 dark:text-neutral-200">{a.status}</td>
                        <td className="py-3 px-4 text-slate-500 dark:text-neutral-400 text-[11px]">{new Date(a.lastCheckedAt || a.updatedAt).toLocaleString()}</td>
                      </tr>
                    ))}
                    {priceAlertsList.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-500 dark:text-neutral-500">
                          No customer price alerts created yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* VIEW 10: NUMBER VERIFICATION MONITOR (V4) */}
          {currentTab === 'verifications' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">Number Verification Gateway Monitor</h2>
                <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                  Audit log of live MTN Up2U & carrier prefix checks from customer pre-checkout verifications.
                </p>
              </div>

              <div className="rounded-2xl border bb-card-border bb-surface-card shadow-xs overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b bb-card-border bb-surface-tint text-slate-500 dark:text-neutral-400 text-[10px] uppercase">
                      <th className="py-3 px-4">Phone Number</th>
                      <th className="py-3 px-4">Network</th>
                      <th className="py-3 px-4">Gateway Status</th>
                      <th className="py-3 px-4">Accepted</th>
                      <th className="py-3 px-4">Reason / Notes</th>
                      <th className="py-3 px-4">Checked At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-neutral-800">
                    {verificationLogs.map(log => (
                      <tr key={log.id} className="hover:bg-black/[0.02] dark:hover:bg-neutral-800/30">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">{log.normalized || log.phone}</td>
                        <td className="py-3 px-4 text-slate-700 dark:text-neutral-300">{log.network}</td>
                        <td className="py-3 px-4 font-mono text-[11px] bb-theme-text font-semibold">{log.apiStatus}</td>
                        <td className="py-3 px-4">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            log.accepted
                              ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40'
                              : 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/40'
                          }`}>
                            {log.accepted ? 'ACCEPTED' : 'REJECTED'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-neutral-400 max-w-xs truncate">{log.reason || 'OK'}</td>
                        <td className="py-3 px-4 text-slate-500 dark:text-neutral-400 text-[11px]">{new Date(log.checkedAt).toLocaleString()}</td>
                      </tr>
                    ))}
                    {verificationLogs.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-500 dark:text-neutral-500">
                          No number verification checks logged yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* VIEW 11: AI COPILOT & CUSTOMER REQUEST NOTIFICATIONS */}
          {currentTab === 'ai_copilot' && (
            <AdminAiCopilotPanel
              requests={aiRequests}
              getHeaders={getAdminHeaders}
              onRefreshRequests={refreshAiRequests}
              onStoreMutated={fetchAdminData}
              onNotifyToast={showAdminToast}
              adminName={user?.displayName}
            />
          )}

          {/* VIEW 12: AGENT SITES & WHITE-LABEL RESELLER TRACKER */}
          {currentTab === 'agent_sites' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white flex items-center gap-2">
                    <Store className="w-5 h-5 bb-theme-text" />
                    <span>White-Label Agent Sites &amp; Customer Tracking</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                    Create, monitor, edit markups, and inspect every registered customer and order across all white-label agent storefronts.
                  </p>
                </div>

                <div className="relative w-64">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
                  <input
                    type="text"
                    value={agentSiteSearch}
                    onChange={(e) => setAgentSiteSearch(e.target.value)}
                    placeholder="Search store, slug, owner..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border bb-card-border bb-surface-card text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  />
                </div>
              </div>

              {/* Agent KPI Row */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="p-4 rounded-2xl bb-surface-card border bb-card-border shadow-xs">
                  <span className="text-xs text-slate-500 dark:text-neutral-400">Active Agent Sites</span>
                  <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                    {agentSitesList.filter(a => a.status === 'active').length} / {agentSitesList.length}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bb-surface-card border bb-card-border shadow-xs">
                  <span className="text-xs text-slate-500 dark:text-neutral-400">Registered Agent Customers</span>
                  <div className="text-2xl font-black bb-theme-text mt-1">
                    {agentSitesTotals.totalRegisteredCustomers}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bb-surface-card border bb-card-border shadow-xs">
                  <span className="text-xs text-slate-500 dark:text-neutral-400">Agent Sales Volume</span>
                  <div className="text-2xl font-black text-slate-900 dark:text-white font-mono mt-1">
                    GH₵ {agentSitesTotals.totalAgentRevenueGhs.toFixed(2)}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bb-surface-card border bb-card-border shadow-xs">
                  <span className="text-xs text-slate-500 dark:text-neutral-400">Agent Markup Earned</span>
                  <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono mt-1">
                    GH₵ {agentSitesTotals.totalAgentMarkupGhs.toFixed(2)}
                  </div>
                </div>
              </div>

              {/* Quick Create Agent Storefront Form */}
              <form
                onSubmit={handleAdminCreateAgentSite}
                className="p-5 rounded-2xl bb-surface-card border bb-card-border shadow-xs space-y-3"
              >
                <h3 className="text-xs font-bold uppercase tracking-wider bb-theme-text">
                  Provision New White-Label Agent Storefront
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs">
                  <input
                    type="text"
                    required
                    value={newAgentStoreName}
                    onChange={(e) => setNewAgentStoreName(e.target.value)}
                    placeholder="Store Name (e.g. AccraData Hub)"
                    className="sm:col-span-2 px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  />
                  <input
                    type="text"
                    value={newAgentSlug}
                    onChange={(e) => setNewAgentSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                    placeholder="Slug (e.g. accra-hub)"
                    className="px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  />
                  <input
                    type="email"
                    value={newAgentOwnerEmail}
                    onChange={(e) => setNewAgentOwnerEmail(e.target.value)}
                    placeholder="Owner email"
                    className="px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  />
                  <input
                    type="tel"
                    required
                    value={newAgentSupportPhone}
                    onChange={(e) => setNewAgentSupportPhone(e.target.value)}
                    placeholder="Support Phone (059...)"
                    className="px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  />
                  <button
                    type="submit"
                    disabled={isSavingAgentSite}
                    className="px-4 py-2 rounded-xl bb-btn-cta font-bold cursor-pointer disabled:opacity-50"
                  >
                    {isSavingAgentSite ? 'Creating...' : 'Create Site'}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-neutral-400">
                  <label className="flex items-center gap-2">
                    <span>Markup %:</span>
                    <input
                      type="number"
                      min="0"
                      max="200"
                      step="0.5"
                      value={newAgentMarkupPct}
                      onChange={(e) => setNewAgentMarkupPct(e.target.value)}
                      className="w-20 px-2 py-1 rounded-lg border bb-card-border bb-surface-tint text-slate-900 dark:text-white font-mono"
                    />
                  </label>
                  <label className="flex items-center gap-2">
                    <span>Fixed Markup GH₵:</span>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={newAgentMarkupFixed}
                      onChange={(e) => setNewAgentMarkupFixed(e.target.value)}
                      className="w-20 px-2 py-1 rounded-lg border bb-card-border bb-surface-tint text-slate-900 dark:text-white font-mono"
                    />
                  </label>
                </div>
              </form>

              {/* Agent Sites Table */}
              <div className="rounded-2xl border bb-card-border bb-surface-card shadow-xs overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b bb-card-border bb-surface-tint text-slate-500 dark:text-neutral-400 uppercase text-[10px]">
                      <th className="py-3 px-4">Storefront &amp; URL</th>
                      <th className="py-3 px-4">Owner</th>
                      <th className="py-3 px-4">Markup</th>
                      <th className="py-3 px-4 text-center">Reg. Customers</th>
                      <th className="py-3 px-4 text-center">Orders / Done</th>
                      <th className="py-3 px-4 text-right">Revenue / Markup</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-neutral-800">
                    {agentSitesList
                      .filter((s) => {
                        if (!agentSiteSearch.trim()) return true;
                        const q = agentSiteSearch.toLowerCase();
                        return (
                          s.storeName.toLowerCase().includes(q) ||
                          s.slug.toLowerCase().includes(q) ||
                          s.ownerEmail.toLowerCase().includes(q)
                        );
                      })
                      .map((site) => (
                        <tr key={site.id} className="hover:bg-black/[0.02] dark:hover:bg-neutral-800/40">
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900 dark:text-white">{site.storeName}</div>
                            <div className="text-[11px] font-mono bb-theme-text">/agent/{site.slug}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="text-slate-800 dark:text-neutral-200">{site.ownerName}</div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-neutral-400">{site.ownerEmail}</div>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-700 dark:text-neutral-300">
                            +{site.markupPercent}%
                            {site.markupFixedGhs ? ` +₵${site.markupFixedGhs.toFixed(2)}` : ''}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleInspectAgentCustomers(site.id)}
                              className="px-2.5 py-1 rounded bb-theme-soft-badge border font-mono font-bold cursor-pointer"
                            >
                              {site.registeredCustomersCount} View
                            </button>
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-slate-800 dark:text-neutral-200">
                            {site.ordersCount} / {site.completedOrdersCount}
                          </td>
                          <td className="py-3 px-4 text-right font-mono">
                            <div className="text-slate-900 dark:text-white font-bold">GH₵ {Number(site.totalRevenueGhs || 0).toFixed(2)}</div>
                            <div className="text-[10px] text-emerald-600 dark:text-emerald-400">
                              +GH₵ {Number(site.totalMarkupEarnedGhs || 0).toFixed(2)}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded ${
                                site.status === 'active'
                                  ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50'
                                  : 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/50'
                              }`}
                            >
                              {site.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(`${window.location.origin}/agent/${site.slug}`);
                                  showAdminToast('success', `Copied storefront URL /agent/${site.slug}`);
                                }}
                                title="Copy Public Store URL"
                                className="p-1.5 rounded bb-surface-tint border bb-card-border bb-card-border-hover text-slate-700 dark:text-neutral-200 cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <a
                                href={`/agent/${site.slug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Open Storefront"
                                className="p-1.5 rounded bb-surface-tint border bb-card-border bb-card-border-hover bb-theme-text"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAgentSite(site);
                                  setEditAgentName(site.storeName);
                                  setEditAgentTagline(site.tagline || '');
                                  setEditAgentPhone(site.supportPhone || '');
                                  setEditAgentMarkupPct(String(site.markupPercent));
                                  setEditAgentMarkupFixed(String(site.markupFixedGhs || 0));
                                  setEditAgentStatus(site.status === 'suspended' ? 'suspended' : 'active');
                                }}
                                title="Edit Agent Site"
                                className="p-1.5 rounded bb-surface-tint border bb-card-border bb-card-border-hover bb-theme-text cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleAgentSiteStatus(site)}
                                className="px-2 py-1 rounded bb-surface-tint border bb-card-border bb-card-border-hover text-[10px] font-bold text-slate-700 dark:text-neutral-200 cursor-pointer"
                              >
                                {site.status === 'active' ? 'Suspend' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAgentSite(site)}
                                title="Delete Agent Site"
                                className="p-1.5 rounded bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900 text-rose-600 dark:text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    {agentSitesList.length === 0 && (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-500 dark:text-neutral-500">
                          No agent sites created yet. Create one above or let customers register one via Agent Sites Portal.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </main>
      </div>

      {/* ========================================================================= */}
      {/* SENSITIVE ACTION PASSWORD RE-ENTRY MODAL (Section 1) */}
      {/* ========================================================================= */}
      {reAuthModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-center justify-center">
          <div onClick={() => setReAuthModalOpen(false)} className="fixed inset-0 bg-slate-950/60 dark:bg-neutral-950/80 backdrop-blur-sm" />

          <div className="relative w-full max-w-md bb-surface-card rounded-3xl border bb-card-border p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b bb-card-border">
              <div className="flex items-center gap-2 bb-theme-text font-bold text-sm">
                <Lock className="w-5 h-5" />
                <span>Sensitive Authorization Challenge</span>
              </div>
              <button onClick={() => setReAuthModalOpen(false)} className="text-slate-400 hover:text-slate-700 dark:text-neutral-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-neutral-300 leading-relaxed">
              Action: <strong className="text-slate-900 dark:text-white">{sensitiveActionDescription}</strong>
            </p>

            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 text-[11px] text-amber-900 dark:text-amber-200">
              <strong>Security Protocol:</strong> Section 1 requires administrative master password re-entry to confirm sensitive system operations.
            </div>

            <form onSubmit={handleVerifyReAuth} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-neutral-300 mb-1">
                  Re-enter Administrative Password
                </label>
                <input
                  type="password"
                  required
                  autoFocus
                  value={reAuthPassword}
                  onChange={(e) => setReAuthPassword(e.target.value)}
                  placeholder="Enter administrative password..."
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>

              {reAuthError && (
                <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                  {reAuthError}
                </p>
              )}

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setReAuthModalOpen(false)}
                  className="w-1/2 py-2.5 px-3 text-xs font-semibold rounded-xl border bb-card-border bb-surface-tint bb-card-border-hover text-slate-700 dark:text-neutral-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-1/2 py-2.5 px-3 text-xs font-bold rounded-xl bb-btn-cta transition-colors cursor-pointer"
                >
                  Authorize & Proceed
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ORDER INSPECTION MODAL */}
      {/* ========================================================================= */}
      {inspectedOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-center justify-center">
          <div onClick={() => setInspectedOrder(null)} className="fixed inset-0 bg-slate-950/60 dark:bg-neutral-950/80 backdrop-blur-sm" />

          <div className="relative w-full max-w-lg bb-surface-card rounded-3xl border bb-card-border p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b bb-card-border">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-sm">
                <Package className="w-5 h-5 bb-theme-text" />
                <span>Order Timeline & Provider Record</span>
              </div>
              <button onClick={() => setInspectedOrder(null)} className="text-slate-400 hover:text-slate-700 dark:text-neutral-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between pb-2 border-b bb-card-border">
                <span className="text-slate-500 dark:text-neutral-400">Order ID:</span>
                <span className="font-mono font-bold bb-theme-text">{inspectedOrder.id}</span>
              </div>
              <div className="flex justify-between pb-2 border-b bb-card-border">
                <span className="text-slate-500 dark:text-neutral-400">Carrier Network:</span>
                <span className="font-semibold text-slate-900 dark:text-white">{inspectedOrder.network}</span>
              </div>
              <div className="flex justify-between pb-2 border-b bb-card-border">
                <span className="text-slate-500 dark:text-neutral-400">Bundle Package:</span>
                <span className="font-semibold text-slate-900 dark:text-white">{inspectedOrder.bundleName}</span>
              </div>
              <div className="flex justify-between pb-2 border-b bb-card-border">
                <span className="text-slate-500 dark:text-neutral-400">Recipient Phone:</span>
                <span className="font-mono text-slate-900 dark:text-white">{inspectedOrder.recipientPhone}</span>
              </div>
              <div className="flex justify-between pb-2 border-b bb-card-border">
                <span className="text-slate-500 dark:text-neutral-400">Price Charged:</span>
                <span className="font-black bb-theme-text">GH₵ {inspectedOrder.priceGhs.toFixed(2)}</span>
              </div>
              {typeof inspectedOrder.supplierCostGhs === 'number' && inspectedOrder.supplierCostGhs > 0 && (
                <div className="flex justify-between pb-2 border-b bb-card-border">
                  <span className="text-slate-500 dark:text-neutral-400">DataSika Cost / Margin:</span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    GH₵ {inspectedOrder.supplierCostGhs.toFixed(2)} (+GH₵ {(inspectedOrder.priceGhs - inspectedOrder.supplierCostGhs).toFixed(2)})
                  </span>
                </div>
              )}
              <div className="flex justify-between pb-2 border-b bb-card-border">
                <span className="text-slate-500 dark:text-neutral-400">Payment Reference:</span>
                <span className="font-mono text-slate-700 dark:text-neutral-300">{inspectedOrder.paymentReference}</span>
              </div>
              <div className="flex justify-between pb-2 border-b bb-card-border">
                <span className="text-slate-500 dark:text-neutral-400">DataSika Order Ref:</span>
                <span className="font-mono bb-theme-text font-semibold">{inspectedOrder.providerOrderReference || 'Pending dispatch'}</span>
              </div>
              <div className="flex justify-between pb-2 border-b bb-card-border">
                <span className="text-slate-500 dark:text-neutral-400">Supplier Reference:</span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400">{inspectedOrder.providerTransactionRef || 'Pending assignment'}</span>
              </div>
              {inspectedOrder.correlationId && (
                <div className="flex justify-between pb-2 border-b bb-card-border">
                  <span className="text-slate-500 dark:text-neutral-400">Correlation ID:</span>
                  <span className="font-mono text-slate-500 dark:text-neutral-400">{inspectedOrder.correlationId}</span>
                </div>
              )}
              <div className="flex justify-between pb-2 border-b bb-card-border">
                <span className="text-slate-500 dark:text-neutral-400">Lifecycle Status:</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-900 dark:text-white capitalize">{inspectedOrder.lifecycleStatus.replace('_', ' ')}</span>
                  {(inspectedOrder.heldForReview || inspectedOrder.providerFulfillmentStatus === 'HOLD') && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-700/50">
                      Held for Review
                    </span>
                  )}
                  {(inspectedOrder.supplierRefunded || inspectedOrder.providerFulfillmentStatus === 'REFUNDED') && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-700/50">
                      Supplier Refunded
                    </span>
                  )}
                </div>
              </div>
              {inspectedOrder.deferredVerification && (
                <div className="p-3 rounded-xl bb-theme-soft-badge border text-[11px] space-y-1.5">
                  <div className="flex items-center justify-between font-bold">
                    <span>Background Verification (Admin-Only)</span>
                    <span className="font-mono uppercase">{inspectedOrder.deferredVerification.status}</span>
                  </div>
                  <p className="opacity-90">
                    Attempts: {inspectedOrder.deferredVerification.attempts}
                    {inspectedOrder.deferredVerification.lastAttemptAt
                      ? ` · Last checked ${new Date(inspectedOrder.deferredVerification.lastAttemptAt).toLocaleTimeString()}`
                      : ''}
                  </p>
                  {inspectedOrder.deferredVerification.lastError && (
                    <p className="text-amber-700 dark:text-amber-300">{inspectedOrder.deferredVerification.lastError}</p>
                  )}
                  {hasPermission('canManageOrders') && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busyDeferredOrderId === inspectedOrder.id}
                        onClick={() => handleRetryDeferredVerification(inspectedOrder.id)}
                        className="px-2.5 py-1 rounded-lg bb-surface-card border bb-card-border bb-card-border-hover bb-theme-text font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Retry Verify (7s)
                      </button>
                      {!inspectedOrder.providerOrderReference && (
                        <button
                          type="button"
                          disabled={busyDeferredOrderId === inspectedOrder.id}
                          onClick={() => handlePlaceDeferredNow(inspectedOrder.id)}
                          className="px-2.5 py-1 rounded-lg bb-btn-cta font-bold cursor-pointer disabled:opacity-50"
                        >
                          Place Order Now
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
              {inspectedOrder.notes && (
                <div className="p-3 rounded-xl bb-surface-tint border bb-card-border text-[11px] text-slate-700 dark:text-neutral-300">
                  <strong>Notes:</strong> {inspectedOrder.notes}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              {inspectedOrder.providerOrderReference && (
                <button
                  type="button"
                  onClick={() => handleSyncOrderCarrierStatus(inspectedOrder)}
                  disabled={syncingOrderCarrierId === inspectedOrder.id}
                  className="flex-1 py-2.5 text-xs font-bold rounded-xl bb-btn-cta flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingOrderCarrierId === inspectedOrder.id ? 'animate-spin' : ''}`} />
                  <span>Sync Carrier Status</span>
                </button>
              )}
              <button
                onClick={() => setInspectedOrder(null)}
                className="flex-1 py-2.5 text-xs font-bold rounded-xl bb-surface-tint border bb-card-border bb-card-border-hover text-slate-800 dark:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ORDER PROBLEM FLAGGING MODAL */}
      {/* ========================================================================= */}
      {flaggingOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-center justify-center">
          <div onClick={() => setFlaggingOrder(null)} className="fixed inset-0 bg-slate-950/60 dark:bg-neutral-950/80 backdrop-blur-sm" />

          <div className="relative w-full max-w-md bb-surface-card rounded-3xl border bb-card-border p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b bb-card-border">
              <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-bold text-sm">
                <Flag className="w-5 h-5" />
                <span>Flag Problematic Order for Review</span>
              </div>
              <button onClick={() => setFlaggingOrder(null)} className="text-slate-400 hover:text-slate-700 dark:text-neutral-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-neutral-300 leading-relaxed">
              Order: <strong className="font-mono bb-theme-text">{flaggingOrder.id}</strong> ({flaggingOrder.recipientPhone})
            </p>

            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700 dark:text-neutral-300">
                Reason for Operational Flagging
              </label>
              <textarea
                rows={3}
                required
                value={flagReasonInput}
                onChange={(e) => setFlagReasonInput(e.target.value)}
                placeholder="e.g. Upstream carrier timeout during peak hour, subscriber reported delayed SMS..."
                className="w-full p-3 text-xs rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-400"
              />
            </div>

            <div className="flex items-center gap-3 pt-2">
              {flaggingOrder.flaggedForReview && (
                <button
                  type="button"
                  onClick={() => handleToggleFlagOrder(flaggingOrder, false)}
                  className="w-1/2 py-2.5 px-3 text-xs font-semibold rounded-xl border bb-card-border bb-surface-tint bb-card-border-hover text-slate-700 dark:text-neutral-300 cursor-pointer"
                >
                  Clear Flag
                </button>
              )}
              <button
                type="button"
                onClick={() => handleToggleFlagOrder(flaggingOrder, true, flagReasonInput)}
                className="w-full py-2.5 px-3 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Save Problem Flag
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MANUAL CORRECTION MODAL (Section 5) */}
      {/* ========================================================================= */}
      {correctingOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-center justify-center">
          <div onClick={() => setCorrectingOrder(null)} className="fixed inset-0 bg-slate-950/60 dark:bg-neutral-950/80 backdrop-blur-sm" />

          <div className="relative w-full max-w-md bb-surface-card rounded-3xl border bb-card-border p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b bb-card-border">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-sm">
                <Edit2 className="w-5 h-5 bb-theme-text" />
                <span>Manual Order Correction</span>
              </div>
              <button onClick={() => setCorrectingOrder(null)} className="text-slate-400 hover:text-slate-700 dark:text-neutral-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 text-[11px] text-amber-900 dark:text-amber-200">
              <strong>Strict Boundary:</strong> Never allows marking an order as successfully delivered without verified fulfillment evidence. Any correction requires a mandatory reason and writes to the immutable audit trail.
            </div>

            <form onSubmit={handleExecuteCorrection} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-neutral-300 mb-1">
                  Recipient Phone Number
                </label>
                <input
                  type="text"
                  value={correctPhoneInput}
                  onChange={(e) => setCorrectPhoneInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-neutral-300 mb-1">
                  Internal Administrative Notes
                </label>
                <textarea
                  rows={2}
                  value={correctNotesInput}
                  onChange={(e) => setCorrectNotesInput(e.target.value)}
                  className="w-full p-2.5 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>

              <div>
                <label className="block font-bold bb-theme-text mb-1">
                  Mandatory Correction Reason
                </label>
                <input
                  type="text"
                  required
                  value={correctReasonInput}
                  onChange={(e) => setCorrectReasonInput(e.target.value)}
                  placeholder="e.g. Subscriber provided updated SIM number via WhatsApp desk"
                  className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCorrectingOrder(null)}
                  className="w-1/2 py-2.5 text-xs font-semibold rounded-xl border bb-card-border bb-surface-tint bb-card-border-hover text-slate-700 dark:text-neutral-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-1/2 py-2.5 text-xs font-bold rounded-xl bb-btn-cta cursor-pointer"
                >
                  Apply Correction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CANCEL ORDER MODAL WITH CODE PROTECTION (Section 5) */}
      {/* ========================================================================= */}
      {cancellingOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-center justify-center">
          <div onClick={() => setCancellingOrder(null)} className="fixed inset-0 bg-slate-950/60 dark:bg-neutral-950/80 backdrop-blur-sm" />

          <div className="relative w-full max-w-md bb-surface-card rounded-3xl border bb-card-border p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b bb-card-border">
              <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-bold text-sm">
                <AlertTriangle className="w-5 h-5" />
                <span>Authorise Order Cancellation</span>
              </div>
              <button onClick={() => setCancellingOrder(null)} className="text-slate-400 hover:text-slate-700 dark:text-neutral-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-neutral-300 leading-relaxed">
              You are cancelling Order <strong className="font-mono bb-theme-text">{cancellingOrder.id}</strong> (GH₵ {cancellingOrder.priceGhs.toFixed(2)} to {cancellingOrder.recipientPhone}).
            </p>

            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/40 text-[11px] text-rose-800 dark:text-rose-200">
              <strong>Accidental Click Protection:</strong> As required by BundleBay security protocols, enter your authorized administrative cancellation confirmation code.
            </div>

            <form onSubmit={handleExecuteCancellation} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-neutral-300 mb-1">
                  Security Confirmation Code
                </label>
                <input
                  type="password"
                  required
                  value={cancellationCodeInput}
                  onChange={(e) => setCancellationCodeInput(e.target.value)}
                  placeholder="Enter confirmation code..."
                  className="w-full px-3 py-2 text-xs font-mono rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-neutral-400 mb-1">
                  Reason for Cancellation
                </label>
                <input
                  type="text"
                  value={cancellationReason}
                  onChange={(e) => setCancellationReason(e.target.value)}
                  placeholder="e.g. Subscriber provided wrong number..."
                  className="w-full px-3 py-2 text-xs rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>

              {cancellationError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {cancellationError}
                </p>
              )}

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCancellingOrder(null)}
                  className="w-1/2 py-2.5 px-3 text-xs font-semibold rounded-xl border bb-card-border bb-surface-tint bb-card-border-hover text-slate-700 dark:text-neutral-300 cursor-pointer"
                >
                  Abort
                </button>
                <button
                  type="submit"
                  disabled={isCancelling}
                  className="w-1/2 py-2.5 px-3 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer"
                >
                  {isCancelling ? 'Verifying Code...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CUSTOMER PROFILE DRAWER MODAL (Section 6) */}
      {/* ========================================================================= */}
      {inspectedCustomer && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-center justify-center">
          <div onClick={() => setInspectedCustomer(null)} className="fixed inset-0 bg-slate-950/60 dark:bg-neutral-950/80 backdrop-blur-sm" />

          <div className="relative w-full max-w-2xl bb-surface-card rounded-3xl border bb-card-border p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b bb-card-border">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-sm">
                <Users className="w-5 h-5 bb-theme-text" />
                <span>Customer Profile, Wallet &amp; History</span>
              </div>
              <button onClick={() => setInspectedCustomer(null)} className="text-slate-400 hover:text-slate-700 dark:text-neutral-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bb-surface-tint border bb-card-border">
                <span className="text-slate-500 dark:text-neutral-400 text-[10px] block">Name</span>
                <span className="font-bold text-slate-900 dark:text-white mt-0.5 block">{inspectedCustomer.displayName}</span>
              </div>
              <div className="p-3 rounded-xl bb-surface-tint border bb-card-border">
                <span className="text-slate-500 dark:text-neutral-400 text-[10px] block">Email</span>
                <span className="font-mono text-slate-900 dark:text-white mt-0.5 block truncate">{inspectedCustomer.email}</span>
              </div>
              <div className="p-3 rounded-xl bb-surface-tint border bb-card-border">
                <span className="text-slate-500 dark:text-neutral-400 text-[10px] block">Wallet Balance</span>
                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <span className="font-bold font-mono text-emerald-600 dark:text-emerald-400">
                    GH₵ {Number(inspectedCustomer.walletBalanceGhs || 0).toFixed(2)}
                  </span>
                  {hasPermission('canManageCustomers') && (
                    <button
                      type="button"
                      onClick={() => openWalletAdjustModal(inspectedCustomer)}
                      className="text-[10px] font-bold bb-theme-text hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                  )}
                </div>
              </div>
              <div className="p-3 rounded-xl bb-surface-tint border bb-card-border">
                <span className="text-slate-500 dark:text-neutral-400 text-[10px] block">Total Topped Up</span>
                <span className="font-bold font-mono bb-theme-text mt-0.5 block">
                  GH₵ {Number(inspectedCustomer.totalToppedUpGhs || 0).toFixed(2)}
                </span>
              </div>
              <div className="p-3 rounded-xl bb-surface-tint border bb-card-border">
                <span className="text-slate-500 dark:text-neutral-400 text-[10px] block">Lifetime Spent</span>
                <span className="font-bold bb-theme-text mt-0.5 block">GH₵ {inspectedCustomer.totalSpentGhs.toFixed(2)}</span>
              </div>
              <div className="p-3 rounded-xl bb-surface-tint border bb-card-border">
                <span className="text-slate-500 dark:text-neutral-400 text-[10px] block">Account Status</span>
                <span className={`text-[10px] font-bold uppercase mt-0.5 inline-block ${
                  inspectedCustomer.status === 'active' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                }`}>
                  {inspectedCustomer.status}
                </span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400 mb-2">
                Wallet &amp; Top-Up History
              </h4>
              <div className="rounded-xl border bb-card-border bb-surface-tint overflow-hidden divide-y divide-slate-100 dark:divide-neutral-800 text-xs max-h-40 overflow-y-auto">
                {walletTransactionsList.filter(
                  wt => wt.userId === inspectedCustomer.uid || wt.userEmail.toLowerCase() === inspectedCustomer.email.toLowerCase()
                ).length === 0 ? (
                  <div className="p-4 text-center text-slate-500 dark:text-neutral-500 text-xs">No wallet transactions on file.</div>
                ) : (
                  walletTransactionsList
                    .filter(wt => wt.userId === inspectedCustomer.uid || wt.userEmail.toLowerCase() === inspectedCustomer.email.toLowerCase())
                    .map(wt => (
                      <div key={wt.id} className="p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono bb-theme-text font-semibold text-[11px]">{wt.reference}</span>
                          <span className="text-slate-700 dark:text-neutral-300 ml-2 truncate">{wt.note}</span>
                        </div>
                        <div className="text-right shrink-0 font-mono">
                          <span className="font-bold text-slate-900 dark:text-white">GH₵ {wt.amountGhs.toFixed(2)}</span>
                          <span className="text-[10px] text-slate-500 dark:text-neutral-500 block">Bal: GH₵ {wt.balanceAfterGhs.toFixed(2)}</span>
                        </div>
                      </div>
                    ))
                )}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400 mb-2">
                Order History on File
              </h4>
              <div className="rounded-xl border bb-card-border bb-surface-tint overflow-hidden divide-y divide-slate-100 dark:divide-neutral-800 text-xs max-h-40 overflow-y-auto">
                {orders.filter(o => o.userEmail?.toLowerCase() === inspectedCustomer.email.toLowerCase() || o.recipientPhone === inspectedCustomer.phone).length === 0 ? (
                  <div className="p-4 text-center text-slate-500 dark:text-neutral-500 text-xs">No orders on file.</div>
                ) : (
                  orders
                    .filter(o => o.userEmail?.toLowerCase() === inspectedCustomer.email.toLowerCase() || o.recipientPhone === inspectedCustomer.phone)
                    .map(o => (
                      <div key={o.id} className="p-3 flex items-center justify-between">
                        <div>
                          <span className="font-mono font-bold bb-theme-text">{o.id}</span>
                          <span className="text-slate-600 dark:text-neutral-400 ml-2">{o.bundleName}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-slate-900 dark:text-white">GH₵ {o.priceGhs.toFixed(2)}</span>
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 capitalize">{o.lifecycleStatus}</span>
                        </div>
                      </div>
                    ))
                )}
              </div>
            </div>

            <button
              onClick={() => setInspectedCustomer(null)}
              className="w-full py-2.5 text-xs font-bold rounded-xl bb-surface-tint border bb-card-border bb-card-border-hover text-slate-800 dark:text-white cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ADMIN EDIT CUSTOMER WALLET BALANCE MODAL */}
      {/* ========================================================================= */}
      {adjustingWalletCustomer && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-center justify-center">
          <div onClick={() => setAdjustingWalletCustomer(null)} className="fixed inset-0 bg-slate-950/60 dark:bg-neutral-950/80 backdrop-blur-sm" />

          <div className="relative w-full max-w-md bb-surface-card rounded-3xl border bb-card-border p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b bb-card-border">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-sm">
                <Wallet className="w-5 h-5" />
                <span>Edit Customer Wallet Balance</span>
              </div>
              <button onClick={() => setAdjustingWalletCustomer(null)} className="text-slate-400 hover:text-slate-700 dark:text-neutral-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bb-surface-tint border bb-card-border text-xs space-y-1">
              <div className="font-bold text-slate-900 dark:text-white">{adjustingWalletCustomer.displayName}</div>
              <div className="text-slate-500 dark:text-neutral-400 font-mono">{adjustingWalletCustomer.email}</div>
              <div className="pt-1 text-slate-700 dark:text-neutral-300">
                Current Balance:{' '}
                <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                  GH₵ {Number(adjustingWalletCustomer.walletBalanceGhs || 0).toFixed(2)}
                </strong>
              </div>
            </div>

            <form onSubmit={handleExecuteWalletAdjustment} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="block font-bold text-slate-700 dark:text-neutral-300">Adjustment Mode</label>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'credit', label: 'Credit (+)' },
                    { id: 'debit', label: 'Debit (-)' },
                    { id: 'set', label: 'Set Exact' }
                  ] as const).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setWalletAdjustMode(m.id)}
                      className={`py-2 px-2 rounded-xl font-bold border cursor-pointer ${
                        walletAdjustMode === m.id
                          ? 'bb-btn-cta border-transparent'
                          : 'bb-surface-tint text-slate-700 dark:text-neutral-300 bb-card-border bb-card-border-hover'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block font-bold text-slate-700 dark:text-neutral-300">
                  {walletAdjustMode === 'set' ? 'New Exact Balance (GH₵)' : 'Amount (GH₵)'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={walletAdjustMode === 'set' ? '0' : '0.01'}
                  required
                  value={walletAmountInput}
                  onChange={(e) => setWalletAmountInput(e.target.value)}
                  placeholder="e.g. 50.00"
                  className="w-full px-3.5 py-2.5 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>

              {walletAmountInput !== '' && Number.isFinite(Number(walletAmountInput)) && (
                <div className="p-3 rounded-xl bb-surface-tint border bb-card-border flex items-center justify-between font-mono">
                  <span className="text-slate-500 dark:text-neutral-400">Preview New Balance:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {(() => {
                      const cur = Number(adjustingWalletCustomer.walletBalanceGhs || 0);
                      const amt = Math.max(0, Number(walletAmountInput) || 0);
                      const next =
                        walletAdjustMode === 'credit'
                          ? cur + amt
                          : walletAdjustMode === 'debit'
                          ? Math.max(0, cur - amt)
                          : amt;
                      return `GH₵ ${cur.toFixed(2)} → GH₵ ${next.toFixed(2)}`;
                    })()}
                  </span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block font-bold text-slate-700 dark:text-neutral-300">
                  Mandatory Audit Reason
                </label>
                <textarea
                  rows={2}
                  required
                  value={walletReasonInput}
                  onChange={(e) => setWalletReasonInput(e.target.value)}
                  placeholder="e.g. Manual refund reconciliation, promo credit, or Paystack settlement correction"
                  className="w-full p-3 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setAdjustingWalletCustomer(null)}
                  className="w-1/2 py-2.5 font-semibold rounded-xl border bb-card-border bb-surface-tint bb-card-border-hover text-slate-700 dark:text-neutral-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAdjustingWallet}
                  className="w-1/2 py-2.5 font-bold rounded-xl bb-btn-cta disabled:opacity-50 cursor-pointer"
                >
                  {isAdjustingWallet ? 'Saving...' : 'Apply Balance Edit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CUSTOMER SUSPENSION REASON MODAL (Section 6) */}
      {/* ========================================================================= */}
      {suspendingCustomer && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-center justify-center">
          <div onClick={() => setSuspendingCustomer(null)} className="fixed inset-0 bg-slate-950/60 dark:bg-neutral-950/80 backdrop-blur-sm" />

          <div className="relative w-full max-w-md bb-surface-card rounded-3xl border bb-card-border p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b bb-card-border">
              <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-bold text-sm">
                <UserX className="w-5 h-5" />
                <span>Customer Account Suspension</span>
              </div>
              <button onClick={() => setSuspendingCustomer(null)} className="text-slate-400 hover:text-slate-700 dark:text-neutral-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-neutral-300">
              Account: <strong className="text-slate-900 dark:text-white">{suspendingCustomer.email}</strong> ({suspendingCustomer.displayName})
            </p>

            {suspendingCustomer.status === 'active' && (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-neutral-300">
                  Suspension Duration
                </label>
                <select
                  value={suspensionDuration}
                  onChange={(e) => setSuspensionDuration(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                >
                  <option value="24_hours">24 Hours</option>
                  <option value="3_days">3 Days</option>
                  <option value="7_days">7 Days</option>
                  <option value="30_days">30 Days</option>
                  <option value="permanent">Permanent / Indefinite</option>
                </select>
              </div>
            )}

            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700 dark:text-neutral-300">
                Mandatory Reason for {suspendingCustomer.status === 'active' ? 'Suspension' : 'Reactivation'}
              </label>
              <textarea
                rows={3}
                required
                value={suspensionReasonInput}
                onChange={(e) => setSuspensionReasonInput(e.target.value)}
                placeholder="e.g. Multiple chargeback disputes reported by Paystack gateway..."
                className="w-full p-3 text-xs rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-400"
              />
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSuspendingCustomer(null)}
                className="w-1/2 py-2.5 text-xs font-semibold rounded-xl border bb-card-border bb-surface-tint bb-card-border-hover text-slate-700 dark:text-neutral-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!suspensionReasonInput.trim()) {
                    showAdminToast('error', 'A reason is required before updating customer status.');
                    return;
                  }
                  handleToggleCustomerStatus(
                    suspendingCustomer,
                    suspendingCustomer.status === 'active' ? 'suspended' : 'active',
                    suspensionReasonInput.trim(),
                    suspensionDuration
                  );
                }}
                className="w-1/2 py-2.5 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Confirm Status
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* EDIT PRODUCT PRICE MODAL (Section 8) */}
      {/* ========================================================================= */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-center justify-center">
          <div onClick={() => setEditingProduct(null)} className="fixed inset-0 bg-slate-950/60 dark:bg-neutral-950/80 backdrop-blur-sm" />

          <div className="relative w-full max-w-md bb-surface-card rounded-3xl border bb-card-border p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b bb-card-border">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-sm">
                <Edit2 className="w-5 h-5 bb-theme-text" />
                <span>Adjust Selling Price</span>
              </div>
              <button onClick={() => setEditingProduct(null)} className="text-slate-400 hover:text-slate-700 dark:text-neutral-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs text-slate-600 dark:text-neutral-300">
              Package: <strong className="text-slate-900 dark:text-white">{editingProduct.name}</strong> ({editingProduct.network} {editingProduct.volumeGb}GB)
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-neutral-300 mb-1">
                New Price (Ghana Cedis - GHS)
              </label>
              <input
                type="number"
                step="0.05"
                min="0"
                required
                value={editPriceInput}
                onChange={(e) => setEditPriceInput(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
              />
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="w-1/2 py-2.5 text-xs font-semibold rounded-xl border bb-card-border bb-surface-tint bb-card-border-hover text-slate-700 dark:text-neutral-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveProductPrice}
                className="w-1/2 py-2.5 text-xs font-bold rounded-xl bb-btn-cta cursor-pointer"
              >
                Save Price
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* EDIT SPEED NOTICE MODAL (Section 10) */}
      {/* ========================================================================= */}
      {editingSpeedNotice && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-center justify-center">
          <div onClick={() => setEditingSpeedNotice(null)} className="fixed inset-0 bg-slate-950/60 dark:bg-neutral-950/80 backdrop-blur-sm" />

          <div className="relative w-full max-w-lg bb-surface-card rounded-3xl border bb-card-border p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b bb-card-border">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-sm">
                <Zap className="w-5 h-5 bb-theme-text" />
                <span>Configure {editingSpeedNotice.network} Delivery Notice</span>
              </div>
              <button onClick={() => setEditingSpeedNotice(null)} className="text-slate-400 hover:text-slate-700 dark:text-neutral-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-neutral-300 mb-1">
                  Headline (Displayed to public)
                </label>
                <input
                  type="text"
                  required
                  value={editingSpeedNotice.headline}
                  onChange={(e) => setEditingSpeedNotice({ ...editingSpeedNotice, headline: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-neutral-300 mb-1">
                  Subtext / Recent Timeline Proof
                </label>
                <input
                  type="text"
                  required
                  value={editingSpeedNotice.subtext}
                  onChange={(e) => setEditingSpeedNotice({ ...editingSpeedNotice, subtext: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-neutral-300 mb-1">
                  Speed ETA Tag (e.g. ~1h 7m)
                </label>
                <input
                  type="text"
                  required
                  value={editingSpeedNotice.speedEta}
                  onChange={(e) => setEditingSpeedNotice({ ...editingSpeedNotice, speedEta: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>

              {/* Quick speed presets */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-neutral-400 mb-1.5">
                  Quick Presets:
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingSpeedNotice({
                      ...editingSpeedNotice,
                      headline: `${editingSpeedNotice.network} on the fast lane — new orders within about 1h 7m.`,
                      subtext: 'Carrier priority dispatch active across Ghana',
                      speedEta: '~1h 7m'
                    })}
                    className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-[10px] hover:bg-emerald-100 dark:hover:bg-emerald-900 cursor-pointer"
                  >
                    ⚡ Fast Lane (~1h 7m)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSpeedNotice({
                      ...editingSpeedNotice,
                      headline: `${editingSpeedNotice.network} Instant Dispatch Active`,
                      subtext: 'Average top-up time within 1 to 5 minutes',
                      speedEta: '1 - 5 mins'
                    })}
                    className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-[10px] hover:bg-emerald-100 dark:hover:bg-emerald-900 cursor-pointer"
                  >
                    🚀 Instant (1 - 5 mins)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSpeedNotice({
                      ...editingSpeedNotice,
                      headline: `${editingSpeedNotice.network} Normal Delivery Active`,
                      subtext: 'Standard queue processing within normal timeframe',
                      speedEta: '15 - 45 mins'
                    })}
                    className="px-2 py-1 rounded-lg bb-surface-tint border bb-card-border bb-card-border-hover text-slate-700 dark:text-neutral-300 text-[10px] cursor-pointer"
                  >
                    ⏱️ Standard (15 - 45 mins)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSpeedNotice({
                      ...editingSpeedNotice,
                      headline: `${editingSpeedNotice.network} experiencing carrier slowdowns`,
                      subtext: 'Temporary upstream queue congestion. All orders will be fulfilled in queue order.',
                      speedEta: 'Slow (~2 - 4h)'
                    })}
                    className="px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-[10px] hover:bg-rose-100 dark:hover:bg-rose-900 cursor-pointer"
                  >
                    ⏳ Slow Delivery (~2 - 4h)
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingSpeedNotice(null)}
                  className="w-1/2 py-2.5 text-xs font-semibold rounded-xl border bb-card-border bb-surface-tint bb-card-border-hover text-slate-700 dark:text-neutral-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveSpeedNotice(editingSpeedNotice)}
                  className="w-1/2 py-2.5 text-xs font-bold rounded-xl bb-btn-cta cursor-pointer"
                >
                  Save & Publish
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* INVITE ADMINISTRATOR MODAL (Section 3) */}
      {/* ========================================================================= */}
      {inviteModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-center justify-center">
          <div onClick={() => setInviteModalOpen(false)} className="fixed inset-0 bg-slate-950/60 dark:bg-neutral-950/80 backdrop-blur-sm" />

          <div className="relative w-full max-w-lg bb-surface-card rounded-3xl border bb-card-border p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b bb-card-border">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-sm">
                <PlusCircle className="w-5 h-5 bb-theme-text" />
                <span>Invite New Administrator</span>
              </div>
              <button onClick={() => setInviteModalOpen(false)} className="text-slate-400 hover:text-slate-700 dark:text-neutral-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {newlyCreatedInvite ? (
              <div className="space-y-4 text-xs">
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 space-y-1">
                  <div className="font-bold">Invitation Successfully Generated!</div>
                  <p className="text-[11px] text-emerald-700 dark:text-neutral-400">
                    The single-use invitation is active for 48 hours. Send this link directly to the invited administrator.
                  </p>
                </div>

                <div className="p-3 rounded-xl bb-surface-tint border bb-card-border space-y-2">
                  <div className="text-[10px] text-slate-500 dark:text-neutral-400 font-medium">Single-Use Link:</div>
                  <div className="font-mono text-[11px] bb-theme-text break-all select-all">
                    {window.location.origin}/#control-centre?invite={newlyCreatedInvite.inviteCode}
                  </div>
                  <button
                    onClick={() => {
                      const link = `${window.location.origin}/#control-centre?invite=${newlyCreatedInvite.inviteCode}`;
                      navigator.clipboard?.writeText(link).catch(() => {});
                      showAdminToast('success', 'Invitation link copied to clipboard.');
                    }}
                    className="w-full py-2 text-xs font-bold rounded-lg bb-btn-cta cursor-pointer"
                  >
                    Copy Link to Clipboard
                  </button>
                </div>

                <button
                  onClick={() => setInviteModalOpen(false)}
                  className="w-full py-2.5 text-xs font-semibold rounded-xl border bb-card-border bb-surface-tint bb-card-border-hover text-slate-700 dark:text-neutral-300 cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleSendInviteSubmit} className="space-y-4 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-neutral-300 mb-1">
                    Administrator Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="e.g. operations@bundlebay.com.gh"
                    className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-neutral-300 mb-1">
                    Primary Role
                  </label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  >
                    <option value="admin">Standard Admin (Granular Permissions)</option>
                    <option value="super_admin">Super Administrator (Full Privileges)</option>
                  </select>
                </div>

                {inviteRole === 'admin' && (
                  <div className="space-y-2">
                    <label className="block font-bold bb-theme-text">
                      Granular Permission Assignments:
                    </label>
                    <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bb-surface-tint border bb-card-border">
                      {Object.keys(invitePermissions).map((permKey) => (
                        <label key={permKey} className="flex items-center gap-2 cursor-pointer text-[11px] text-slate-700 dark:text-neutral-300">
                          <input
                            type="checkbox"
                            checked={invitePermissions[permKey as keyof AdminPermissions]}
                            onChange={(e) => {
                              setInvitePermissions(prev => ({
                                ...prev,
                                [permKey]: e.target.checked
                              }));
                            }}
                            className="rounded border-slate-300 dark:border-neutral-700 accent-[var(--bb-600)]"
                          />
                          <span>{permKey.replace(/^can/, '')}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setInviteModalOpen(false)}
                    className="w-1/2 py-2.5 text-xs font-semibold rounded-xl border bb-card-border bb-surface-tint bb-card-border-hover text-slate-700 dark:text-neutral-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="w-1/2 py-2.5 text-xs font-bold rounded-xl bb-btn-cta cursor-pointer"
                  >
                    Generate Invitation
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* EDIT ADMIN PERMISSIONS MODAL (Section 10) */}
      {/* ========================================================================= */}
      {editingAdminPermissions && adminPermissionsState && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-center justify-center">
          <div onClick={() => setEditingAdminPermissions(null)} className="fixed inset-0 bg-slate-950/60 dark:bg-neutral-950/80 backdrop-blur-sm" />

          <div className="relative w-full max-w-lg bb-surface-card rounded-3xl border bb-card-border p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b bb-card-border">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-sm">
                <Shield className="w-5 h-5 bb-theme-text" />
                <span>Edit Permissions for {editingAdminPermissions.displayName}</span>
              </div>
              <button onClick={() => setEditingAdminPermissions(null)} className="text-slate-400 hover:text-slate-700 dark:text-neutral-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs text-slate-500 dark:text-neutral-400 font-mono">
              Account: {editingAdminPermissions.email} · Role: {editingAdminPermissions.role}
            </div>

            <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bb-surface-tint border bb-card-border text-xs">
              {Object.keys(adminPermissionsState).map((permKey) => (
                <label key={permKey} className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-neutral-300">
                  <input
                    type="checkbox"
                    checked={adminPermissionsState[permKey as keyof AdminPermissions]}
                    onChange={(e) => {
                      setAdminPermissionsState(prev => prev ? ({
                        ...prev,
                        [permKey]: e.target.checked
                      }) : null);
                    }}
                    className="rounded border-slate-300 dark:border-neutral-700 accent-[var(--bb-600)]"
                  />
                  <span>{permKey.replace(/^can/, '')}</span>
                </label>
              ))}
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingAdminPermissions(null)}
                className="w-1/2 py-2.5 text-xs font-semibold rounded-xl border bb-card-border bb-surface-tint bb-card-border-hover text-slate-700 dark:text-neutral-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveAdminPermissions}
                className="w-1/2 py-2.5 text-xs font-bold rounded-xl bb-btn-cta cursor-pointer"
              >
                Save Permissions
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Permanent Admin Revocation Modal */}
      {adminToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 dark:bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md bb-surface-card rounded-3xl border bb-card-border p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b bb-card-border">
              <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-bold text-sm">
                <AlertTriangle className="w-5 h-5" />
                <span>Revoke Administrator Access</span>
              </div>
              <button onClick={() => setAdminToDelete(null)} className="text-slate-400 hover:text-slate-700 dark:text-neutral-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-neutral-300 leading-relaxed">
              Are you sure you want to permanently revoke Control Centre access for{' '}
              <strong className="text-slate-900 dark:text-white font-mono">{adminToDelete.email}</strong>? This action is recorded in the audit log.
            </p>
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setAdminToDelete(null)}
                className="w-1/2 py-2.5 text-xs font-semibold rounded-xl border bb-card-border bb-surface-tint bb-card-border-hover text-slate-700 dark:text-neutral-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteAdmin(adminToDelete, true)}
                className="w-1/2 py-2.5 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Revoke Access
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Non-blocking Admin Toast Notification */}
      {adminToast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-2xl border shadow-xl text-xs font-semibold flex items-center gap-2.5 ${
            adminToast.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/95 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100'
              : 'bg-emerald-50 dark:bg-emerald-950/95 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
          }`}
        >
          {adminToast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          <span className="flex-1">{adminToast.message}</span>
          <button
            type="button"
            onClick={() => setAdminToast(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Inspect Agent Registered Customers & Orders Modal */}
      {inspectedAgentData && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-center justify-center">
          <div onClick={() => setInspectedAgentData(null)} className="fixed inset-0 bg-slate-950/60 dark:bg-neutral-950/80 backdrop-blur-sm" />
          <div className="relative w-full max-w-3xl bb-surface-card rounded-3xl border bb-card-border p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b bb-card-border">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{inspectedAgentData.site.storeName} — Customer Roster</h3>
                <p className="text-[11px] font-mono bb-theme-text">/agent/{inspectedAgentData.site.slug}</p>
              </div>
              <button onClick={() => setInspectedAgentData(null)} className="text-slate-400 hover:text-slate-700 dark:text-neutral-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase text-slate-500 dark:text-neutral-400">
                Registered Customers ({inspectedAgentData.customers.length})
              </h4>
              <div className="rounded-xl border bb-card-border bb-surface-tint max-h-56 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b bb-card-border text-[10px] uppercase text-slate-500 dark:text-neutral-500">
                    <tr>
                      <th className="py-2 px-3">Customer</th>
                      <th className="py-2 px-3">Phone</th>
                      <th className="py-2 px-3 text-center">Orders</th>
                      <th className="py-2 px-3 text-right">Spent</th>
                      <th className="py-2 px-3 text-right">Registered</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-neutral-800">
                    {inspectedAgentData.customers.map((ac) => (
                      <tr key={ac.id}>
                        <td className="py-2 px-3">
                          <div className="font-bold text-slate-900 dark:text-white">{ac.displayName}</div>
                          <div className="text-[10px] font-mono text-slate-500 dark:text-neutral-400">{ac.email}</div>
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-700 dark:text-neutral-300">{ac.phone}</td>
                        <td className="py-2 px-3 text-center font-bold text-slate-900 dark:text-white">{ac.ordersCount}</td>
                        <td className="py-2 px-3 text-right font-mono text-emerald-600 dark:text-emerald-400">
                          GH₵ {Number(ac.totalSpentGhs || 0).toFixed(2)}
                        </td>
                        <td className="py-2 px-3 text-right text-[10px] text-slate-500 dark:text-neutral-500">
                          {new Date(ac.registeredAt).toLocaleDateString('en-GB')}
                        </td>
                      </tr>
                    ))}
                    {inspectedAgentData.customers.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-500 dark:text-neutral-500">
                          No registered customers under this storefront yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase text-slate-500 dark:text-neutral-400">
                Recent Storefront Orders ({inspectedAgentData.orders.length})
              </h4>
              <div className="rounded-xl border bb-card-border bb-surface-tint max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-neutral-800 text-xs">
                {inspectedAgentData.orders.map((ord) => (
                  <div key={ord.id} className="p-2.5 flex items-center justify-between">
                    <div>
                      <span className="font-mono font-bold bb-theme-text">{ord.id}</span>
                      <span className="text-slate-700 dark:text-neutral-300 ml-2">{ord.bundleName} → {ord.recipientPhone}</span>
                    </div>
                    <div className="font-mono text-right">
                      <span className="text-slate-900 dark:text-white font-bold">GH₵ {ord.priceGhs.toFixed(2)}</span>
                      <span className="ml-2 text-[10px] text-emerald-600 dark:text-emerald-400 capitalize">{ord.lifecycleStatus}</span>
                    </div>
                  </div>
                ))}
                {inspectedAgentData.orders.length === 0 && (
                  <div className="p-4 text-center text-slate-500 dark:text-neutral-500">No orders placed through this agent site yet.</div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setInspectedAgentData(null)}
              className="w-full py-2.5 text-xs font-bold rounded-xl bb-surface-tint border bb-card-border bb-card-border-hover text-slate-800 dark:text-white cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Edit Agent Site Markup & Details Modal */}
      {editingAgentSite && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-center justify-center">
          <div onClick={() => setEditingAgentSite(null)} className="fixed inset-0 bg-slate-950/60 dark:bg-neutral-950/80 backdrop-blur-sm" />
          <div className="relative w-full max-w-md bb-surface-card rounded-3xl border bb-card-border p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b bb-card-border">
              <div className="flex items-center gap-2 bb-theme-text font-bold text-sm">
                <Store className="w-5 h-5" />
                <span>Edit Agent Site</span>
              </div>
              <button onClick={() => setEditingAgentSite(null)} className="text-slate-400 hover:text-slate-700 dark:text-neutral-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedAgentSite} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 dark:text-neutral-300 font-bold mb-1">Store Name</label>
                <input
                  type="text"
                  required
                  value={editAgentName}
                  onChange={(e) => setEditAgentName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>
              <div>
                <label className="block text-slate-700 dark:text-neutral-300 font-bold mb-1">Tagline</label>
                <input
                  type="text"
                  value={editAgentTagline}
                  onChange={(e) => setEditAgentTagline(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>
              <div>
                <label className="block text-slate-700 dark:text-neutral-300 font-bold mb-1">Support Phone</label>
                <input
                  type="tel"
                  required
                  value={editAgentPhone}
                  onChange={(e) => setEditAgentPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-neutral-300 font-bold mb-1">Markup (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="200"
                    step="0.5"
                    value={editAgentMarkupPct}
                    onChange={(e) => setEditAgentMarkupPct(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-neutral-300 font-bold mb-1">Fixed (GH₵)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={editAgentMarkupFixed}
                    onChange={(e) => setEditAgentMarkupFixed(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-700 dark:text-neutral-300 font-bold mb-1">Status</label>
                <select
                  value={editAgentStatus}
                  onChange={(e) => setEditAgentStatus(e.target.value as 'active' | 'suspended')}
                  className="w-full px-3 py-2 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                >
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingAgentSite(null)}
                  className="w-1/2 py-2.5 rounded-xl border bb-card-border bb-surface-tint bb-card-border-hover text-slate-700 dark:text-neutral-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingAgentSite}
                  className="w-1/2 py-2.5 rounded-xl bb-btn-cta font-bold cursor-pointer"
                >
                  {isSavingAgentSite ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Copy,
  Gift,
  Share2,
  Sparkles,
  UserPlus,
  Users,
  ArrowRight,
  Lock
} from 'lucide-react';
import { ReferralSummary } from '../types';
import { useAuth } from '../context/AuthContext';
import {
  attributeReferralCode,
  fetchMyReferrals,
  getPendingReferralCode
} from '../lib/referrals';

interface ReferralProgramCardProps {
  variant?: 'full' | 'compact';
  onOpenFull?: () => void;
  onOpenAuth?: () => void;
}

export const ReferralProgramCard: React.FC<ReferralProgramCardProps> = ({
  variant = 'full',
  onOpenFull,
  onOpenAuth
}) => {
  const { user } = useAuth();
  const [summary, setSummary] = useState<ReferralSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | null>(null);
  const [friendCodeInput, setFriendCodeInput] = useState(() => getPendingReferralCode());
  const [linking, setLinking] = useState(false);
  const [linkFeedback, setLinkFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadSummary = async () => {
    if (!user) {
      setSummary(null);
      return;
    }
    setLoading(true);
    const data = await fetchMyReferrals();
    setSummary(data);
    setLoading(false);
  };

  useEffect(() => {
    void loadSummary();
  }, [user?.uid]);

  const handleCopy = async (text: string, key: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleApplyFriendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendCodeInput.trim()) return;
    setLinking(true);
    setLinkFeedback(null);
    const res = await attributeReferralCode(friendCodeInput.trim());
    setLinking(false);
    if (res.ok && res.summary) {
      setSummary(res.summary);
      setLinkFeedback({
        type: 'ok',
        text: 'Referral code linked! Place your first paid order to count toward your friend’s reward.'
      });
    } else {
      setLinkFeedback({ type: 'err', text: res.error || 'Could not apply code.' });
    }
  };

  const handleWhatsAppShare = () => {
    if (!summary) return;
    const message = `Buy cheap non-expiry MTN, Telecel & AT data on BundleBayGH! Join with my referral link (${summary.referralCode}) before your first order: ${summary.shareUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
  };

  if (variant === 'compact') {
    const progress = summary?.cycleProgress ?? 0;
    const credits = summary?.creditsGhs ?? 0;
    return (
      <div className="rounded-2xl bb-surface-card border bb-card-border p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bb-btn-cta flex items-center justify-center shrink-0">
            <Gift className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100">
                Invite 5 Friends, Earn GH₵ 1.00 Credit
              </h3>
              {credits > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold tabular-nums">
                  GH₵ {credits.toFixed(2)} Ready
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Credited once each of your 5 invited friends places at least 1 order. Optional at checkout &amp; never expires.
            </p>
            {user && summary && (
              <div className="mt-2.5 flex items-center gap-2">
                <div className="flex items-center gap-1">
                  {[0, 1, 2, 3, 4].map(slot => (
                    <span
                      key={slot}
                      className={`w-5 h-1.5 rounded-full transition-colors ${
                        slot < progress
                          ? 'bg-emerald-500'
                          : 'bg-slate-200 dark:bg-slate-700'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                  {progress}/5 toward next GH₵ 1.00
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {user && summary ? (
            <>
              <button
                type="button"
                onClick={() => void handleCopy(summary.shareUrl, 'link')}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border bb-card-border bg-white/80 dark:bg-slate-900/80 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                {copiedKey === 'link' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Invite Link</span>
                  </>
                )}
              </button>
              {onOpenFull && (
                <button
                  type="button"
                  onClick={onOpenFull}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bb-btn-cta text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  <span>Referral Card</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth || onOpenFull}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bb-btn-cta text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Sign In to Get Invite Link</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-3xl bb-surface-card border bb-card-border p-6 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-2xl bb-btn-cta flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
            Refer Friends &amp; Earn GH₵ 1.00 Credit
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Sign in to get your personal referral code. When 5 friends join with your code and each places at least 1 order, you unlock GH₵ 1.00 checkout credit that never expires.
          </p>
        </div>
        {onOpenAuth && (
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bb-btn-cta text-xs font-bold cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Sign In to Start Referring</span>
          </button>
        )}
      </div>
    );
  }

  const progress = summary?.cycleProgress ?? 0;
  const pct = Math.round((progress / 5) * 100);

  return (
    <div className="space-y-5">
      {/* Main Stamp Card & Credit Summary */}
      <div className="rounded-3xl bb-surface-card border bb-card-border p-5 sm:p-6 space-y-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bb-btn-cta flex items-center justify-center shrink-0">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider bb-theme-text">
                <Sparkles className="w-3 h-3" />
                BundleBay Rewards
              </span>
              <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100">
                5 Qualified Friends = GH₵ 1.00 Credit
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Credited automatically once all 5 friends complete their 1st order. Use anytime at checkout—never expires.
              </p>
            </div>
          </div>

          <div className="px-4 py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 shrink-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Available Credit
            </div>
            <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
              GH₵ {(summary?.creditsGhs ?? 0).toFixed(2)}
            </div>
            <div className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 tabular-nums">
              Total earned: GH₵ {(summary?.totalEarnedGhs ?? 0).toFixed(2)}
            </div>
          </div>
        </div>

        {/* 5-Slot Animated Stamp Card */}
        <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-slate-700 dark:text-slate-200">
              Current Cycle Progress
            </span>
            <span className="bb-theme-text tabular-nums">
              {progress} / 5 Friends Qualified
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2 sm:gap-3">
            {[0, 1, 2, 3, 4].map(idx => {
              const filled = idx < progress;
              return (
                <motion.div
                  key={idx}
                  initial={false}
                  animate={{ scale: filled ? 1 : 0.96 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                  className={`flex flex-col items-center justify-center py-2.5 px-1 rounded-xl border text-center transition-colors ${
                    filled
                      ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                      : 'bg-white dark:bg-slate-950 text-slate-400 border-dashed border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {filled ? (
                    <Check className="w-4 h-4 mb-0.5" />
                  ) : (
                    <span className="text-xs font-extrabold tabular-nums">#{idx + 1}</span>
                  )}
                  <span className="text-[10px] font-bold">
                    {filled ? 'Ordered' : 'Invite'}
                  </span>
                </motion.div>
              );
            })}
          </div>

          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <motion.div
              className="h-full bg-emerald-500 rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {progress === 0
              ? 'Share your link below—5 friends placing 1 order unlocks GH₵ 1.00 credit.'
              : `${5 - progress} more friend${5 - progress === 1 ? '' : 's'} with at least 1 paid order needed for your next GH₵ 1.00!`}
          </p>
        </div>

        {/* Code & Invite Actions */}
        {loading && !summary ? (
          <div className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
        ) : summary ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl border bb-card-border bg-white/80 dark:bg-slate-950/60 p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Your Referral Code
                </div>
                <div className="font-mono text-sm font-extrabold text-slate-900 dark:text-slate-100 truncate">
                  {summary.referralCode}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy(summary.referralCode, 'code')}
                className="inline-flex items-center gap-1 h-9 px-3 rounded-lg border bb-card-border text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                {copiedKey === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'code' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopy(summary.shareUrl, 'link')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 h-11 px-3 rounded-xl border bb-card-border bg-white/80 dark:bg-slate-950/60 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                {copiedKey === 'link' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                <span>{copiedKey === 'link' ? 'Invite Link Copied' : 'Copy Invite Link'}</span>
              </button>
              <button
                type="button"
                onClick={handleWhatsAppShare}
                className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl bg-[#16A34A] hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer shrink-0"
              >
                <Share2 className="w-4 h-4" />
                <span>WhatsApp</span>
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Apply a Friend's Code (Only if not yet attributed and before 1st order) */}
      {summary && !summary.referredByCode && !summary.hasPlacedFirstOrder && (
        <form
          onSubmit={handleApplyFriendCode}
          className="rounded-2xl bb-surface-card border bb-card-border p-4 space-y-2.5"
        >
          <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
            Have a friend’s referral code?
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={friendCodeInput}
              onChange={e => setFriendCodeInput(e.target.value.toUpperCase())}
              placeholder="Enter code (e.g. BB-ABC123)"
              maxLength={20}
              className="flex-1 h-10 px-3 rounded-xl border bb-card-border bg-white dark:bg-slate-950 text-xs font-mono font-bold text-slate-900 dark:text-slate-100 focus:outline-none"
            />
            <button
              type="submit"
              disabled={linking || !friendCodeInput.trim()}
              className="h-10 px-4 rounded-xl bb-btn-cta text-xs font-bold whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              {linking ? 'Linking...' : 'Apply Code'}
            </button>
          </div>
          {linkFeedback && (
            <p
              className={`text-xs font-semibold ${
                linkFeedback.type === 'ok'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {linkFeedback.text}
            </p>
          )}
        </form>
      )}

      {summary?.referredByCode && (
        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span>
            Referred by code <strong className="font-mono">{summary.referredByCode}</strong>
          </span>
          <span className="font-bold">
            {summary.hasPlacedFirstOrder ? '1st Order Completed ✓' : 'Complete 1st order to count'}
          </span>
        </div>
      )}

      {/* Invited Friends List */}
      <div className="rounded-2xl bb-surface-card border bb-card-border p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-slate-100">
            <Users className="w-4 h-4 bb-theme-text" />
            <span>Invited Friends ({summary?.totalInvitedFriends ?? 0})</span>
          </div>
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
            {summary?.totalQualifiedFriends ?? 0} Qualified
          </span>
        </div>

        {!summary || summary.referrals.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
            No friends joined yet. Share your link to start filling your 5-friend card!
          </p>
        ) : (
          <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
            {summary.referrals.map(item => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-200">{item.displayName}</div>
                  <div className="text-[11px] text-slate-400">
                    Joined {new Date(item.createdAt).toLocaleDateString()}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap ${
                    item.status === 'qualified'
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {item.status === 'qualified' ? 'Qualified ✓' : 'Needs 1st Order'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

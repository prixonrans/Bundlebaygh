import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Copy, Gift, Share2, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { fetchMyReferrals } from '../lib/referrals';
import { ReferralSummary } from '../types';

interface PostOrderReferralPromptProps {
  bundleLabel: string;
  recipientCount?: number;
  onOpenAuth?: () => void;
}

export const PostOrderReferralPrompt: React.FC<PostOrderReferralPromptProps> = ({
  bundleLabel,
  recipientCount = 1,
  onOpenAuth
}) => {
  const { isAuthenticated, user } = useAuth();
  const [summary, setSummary] = useState<ReferralSummary | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    if (!isAuthenticated || !user?.uid) {
      setSummary(null);
      return;
    }
    fetchMyReferrals()
      .then((res) => {
        if (active && res) setSummary(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.uid]);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const shareUrl = summary?.shareUrl || `${origin}/`;
  const progress = summary?.cycleProgress ?? 0;

  const handleCopyInvite = () => {
    if (!shareUrl || typeof navigator === 'undefined') return;
    navigator.clipboard
      ?.writeText(shareUrl)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      })
      .catch(() => {});
  };

  const handleShareWhatsApp = () => {
    const text = summary?.referralCode
      ? `Just got ${bundleLabel} on BundleBayGH (${recipientCount > 1 ? `${recipientCount} numbers` : 'fast delivery'})! Use my link (${summary.referralCode}) for cheap MTN, Telecel & AT non-expiry data: ${shareUrl}`
      : `Just bought ${bundleLabel} on BundleBayGH! Grab cheap MTN, Telecel & AT non-expiry data here: ${shareUrl}`;
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className="p-4 rounded-2xl border bb-card-border bb-surface-card text-left space-y-3 no-print"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bb-nav-active border flex items-center justify-center shrink-0">
            <Gift className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider bb-theme-text flex items-center gap-1">
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>Share &amp; Earn GH₵ 1.00 Credit</span>
            </p>
            <p className="text-xs font-semibold text-slate-900 dark:text-white mt-0.5">
              {summary
                ? `${progress}/5 friends ordered · ${5 - progress} more for GH₵ 1.00 credit`
                : 'Invite 5 friends who place 1 order to unlock GH₵ 1.00 credit'}
            </p>
          </div>
        </div>

        {summary && summary.creditsGhs > 0 && (
          <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold tabular-nums shrink-0">
            GH₵ {summary.creditsGhs.toFixed(2)} Ready
          </span>
        )}
      </div>

      {summary && (
        <div className="flex items-center gap-1.5" aria-label={`Referral cycle progress ${progress} of 5`}>
          {[0, 1, 2, 3, 4].map((slot) => (
            <span
              key={slot}
              className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                slot < progress ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-800'
              }`}
            />
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <motion.button
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={handleShareWhatsApp}
          className="flex-1 min-w-[140px] min-h-[38px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Share2 className="w-3.5 h-3.5 shrink-0" />
          <span>Share on WhatsApp</span>
        </motion.button>

        {summary ? (
          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={handleCopyInvite}
            className="min-h-[38px] px-3.5 py-2 rounded-xl border bb-card-border bb-surface-tint text-xs font-bold text-slate-800 dark:text-slate-200 hover:opacity-90 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            {copied ? (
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
          </motion.button>
        ) : onOpenAuth ? (
          <button
            type="button"
            onClick={onOpenAuth}
            className="min-h-[38px] px-3.5 py-2 rounded-xl border bb-card-border bb-surface-tint text-xs font-bold bb-theme-text hover:opacity-90 cursor-pointer whitespace-nowrap"
          >
            Sign In for Personal Code
          </button>
        ) : null}
      </div>
    </motion.div>
  );
};

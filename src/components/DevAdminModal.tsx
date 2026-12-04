import React, { useState } from 'react';
import { ShieldCheck, Lock, Mail, KeyRound, AlertTriangle, CheckCircle2, ArrowRight, Loader2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface DevAdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const DevAdminModal: React.FC<DevAdminModalProps> = ({
  isOpen,
  onClose,
  onSuccess
}) => {
  const { setAdminSession } = useAuth();

  const [step, setStep] = useState<'credentials' | 'private_key'>('credentials');
  const [email, setEmail] = useState('coverup812@gmail.com');
  const [password, setPassword] = useState('');
  const [privateKey, setPrivateKey] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setIsError(false);
    setIsSubmitting(true);

    try {
      if (step === 'credentials') {
        const res = await fetch('/api/admin/dev-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            step: 'credentials',
            email: email.trim(),
            password: password.trim()
          })
        });

        const data = await res.json();
        setIsSubmitting(false);

        if (!res.ok || !data.success) {
          setIsError(true);
          setFeedback(data.error || 'Invalid administrator email or password.');
          return;
        }

        // Credentials passed; proceed to mandatory Step 2
        setStep('private_key');
        setFeedback('Step 1 Verified. Enter additional master private password to unlock panel.');
      } else {
        // Step 2: Private Master Password verification
        const res = await fetch('/api/admin/dev-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            step: 'verify_private_key',
            email: email.trim(),
            password: password.trim(),
            privateKey: privateKey.trim()
          })
        });

        const data = await res.json();
        setIsSubmitting(false);

        if (!res.ok || !data.success) {
          setIsError(true);
          setFeedback(data.error || 'Invalid private master password.');
          return;
        }

        // Save verified server-signed admin session and sync React AuthContext immediately
        if (data.adminUser && (data.token || data.adminToken)) {
          setAdminSession(data.adminUser, data.token || data.adminToken);
        }

        setPassword('');
        setPrivateKey('');
        setIsError(false);
        setFeedback('Master authorization confirmed! Launching Developer Control Centre...');
        setTimeout(() => {
          setStep('credentials');
          setFeedback(null);
          onSuccess();
        }, 400);
      }
    } catch (err: any) {
      setIsSubmitting(false);
      setIsError(true);
      setFeedback(err.message || 'Error authenticating with backend.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto p-4 flex items-center justify-center animate-in fade-in duration-200">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-md"
      />

      <div className="relative w-full max-w-md bb-surface-card border bb-card-border rounded-3xl p-6 sm:p-7 shadow-2xl space-y-6 text-slate-900 dark:text-white">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b bb-card-border">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bb-theme-soft-badge border flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold tracking-widest uppercase bb-theme-text block">
                Backend Access Gateway (/admin/Dev)
              </span>
              <h3 className="text-lg font-bold font-display text-slate-900 dark:text-white">
                Developer Admin Panel
              </h3>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Steps indicator */}
        <div className="flex items-center gap-2 text-[11px] font-bold">
          <div
            className={`flex-1 py-1.5 px-3 rounded-xl border text-center transition-colors ${
              step === 'credentials'
                ? 'bb-nav-active'
                : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
            }`}
          >
            1. Admin Credentials
          </div>
          <ArrowRight className="w-3.5 h-3.5 text-slate-400 dark:text-neutral-600 shrink-0" />
          <div
            className={`flex-1 py-1.5 px-3 rounded-xl border text-center transition-colors ${
              step === 'private_key'
                ? 'bb-nav-active'
                : 'bb-surface-tint bb-card-border text-slate-500 dark:text-neutral-500'
            }`}
          >
            2. Master Private Key
          </div>
        </div>

        {/* Feedback Alert */}
        {feedback && (
          <div
            className={`p-3.5 rounded-2xl text-xs flex items-start gap-2.5 ${
              isError
                ? 'bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                : 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {isError ? <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> : <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
            <span className="leading-relaxed">{feedback}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {step === 'credentials' ? (
            <>
              <div>
                <label className="block font-bold text-slate-700 dark:text-neutral-300 mb-1">
                  Administrator Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-neutral-300 mb-1">
                  Admin Access Key / Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter administrator access key"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border bb-card-border bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)]"
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-neutral-400 mt-1">
                  Enter the administrator access key configured on the server.
                </p>
              </div>
            </>
          ) : (
            <div>
              <label className="block font-bold text-slate-800 dark:text-neutral-200 mb-1">
                Confirm Administrator Access Key
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 bb-theme-text" />
                <input
                  type="password"
                  required
                  autoFocus
                  value={privateKey}
                  onChange={(e) => setPrivateKey(e.target.value)}
                  placeholder="Re-enter administrator access key"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border bb-theme-border bb-surface-tint text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[var(--bb-500)] text-sm"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-neutral-400 mt-1.5 leading-relaxed">
                Verified against your server access key before issuing a signed session token.
              </p>
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 px-4 text-xs font-bold rounded-xl bb-btn-cta transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {step === 'credentials'
                ? (isSubmitting ? 'Verifying...' : 'Verify Step 1 →')
                : (isSubmitting ? 'Unlocking Vault...' : 'Authorize & Open Panel')}
            </button>
          </div>

          {step === 'private_key' && (
            <button
              type="button"
              onClick={() => {
                setStep('credentials');
                setFeedback(null);
              }}
              className="w-full text-center text-xs text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white pt-1 cursor-pointer"
            >
              ← Back to credentials
            </button>
          )}
        </form>

      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { X, ShieldCheck, AlertCircle, CheckCircle2, PhoneCall, Loader2, UserCheck, Info, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MobileNetwork, MomoLookupResult, NumberVerificationResult, VerifiedNumberRecord } from '../types';
import { useAuth } from '../context/AuthContext';
import { auth } from '../lib/firebase';
import { detectGhanaNetworkFast, fetchMomoNameFast, getCachedMomoName, normalizeGhana10Digit } from '../lib/momoLookup';
import {
  getStoredVerifiedMtnNumber,
  listStoredVerifiedMtnNumbers,
  removeStoredVerifiedMtnNumber,
  saveVerifiedMtnNumber
} from '../lib/verifiedNumbers';

interface NumberVerifierModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NumberVerifierModal: React.FC<NumberVerifierModalProps> = ({ isOpen, onClose }) => {
  const { user } = useAuth();
  const [phone, setPhone] = useState('');
  const [network, setNetwork] = useState<MobileNetwork>('MTN');
  const [isChecking, setIsChecking] = useState(false);
  const [result, setResult] = useState<NumberVerificationResult | null>(null);
  const [instantMomo, setInstantMomo] = useState<MomoLookupResult | null>(null);
  const [isLookingUpMomo, setIsLookingUpMomo] = useState(false);
  const [savedVerifiedList, setSavedVerifiedList] = useState<VerifiedNumberRecord[]>(() => listStoredVerifiedMtnNumbers());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSavedVerifiedList(listStoredVerifiedMtnNumbers());
    }
  }, [isOpen]);

  useEffect(() => {
    const clean10 = normalizeGhana10Digit(phone);
    if (!clean10) {
      setInstantMomo(null);
      setIsLookingUpMomo(false);
      return;
    }
    const fastNet = detectGhanaNetworkFast(clean10);
    const targetNet = fastNet !== 'Unknown' ? fastNet : network;
    const cached = getCachedMomoName(clean10, targetNet);
    if (cached) {
      setInstantMomo(cached);
      setIsLookingUpMomo(false);
      return;
    }
    let cancelled = false;
    setIsLookingUpMomo(true);
    fetchMomoNameFast(clean10, targetNet)
      .then((momo) => {
        if (!cancelled && momo) setInstantMomo(momo);
      })
      .finally(() => {
        if (!cancelled) setIsLookingUpMomo(false);
      });
    return () => {
      cancelled = true;
    };
  }, [phone, network]);

  const runVerification = async (targetPhone: string, forceRefresh = false) => {
    const clean10 = normalizeGhana10Digit(targetPhone);
    setIsChecking(true);
    setError(null);
    setResult(null);

    if (network === 'MTN' && clean10 && !forceRefresh) {
      const stored = getStoredVerifiedMtnNumber(clean10);
      if (stored) {
        setResult({
          valid: true,
          formattedNumber: clean10,
          detectedNetwork: 'MTN',
          matchesSelectedNetwork: true,
          carrierStatus: 'ACTIVE',
          momoLookup: instantMomo || undefined,
          storedVerified: true,
          verificationMs: 0,
          dataMartVerification: {
            accepted: true,
            normalized: clean10,
            reason: null,
            verifiedAt: stored.verifiedAt,
            apiStatus: 'success',
            storedVerified: true,
            verificationMs: 0,
            gatewayMessage: 'Verified & saved automatically — instant checkout ready.'
          }
        });
        setIsChecking(false);
        return;
      }
    }

    const controller = new AbortController();
    let timedOut = false;
    const timeoutHandle = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 13000);

    try {
      const res = await fetch('/api/verify-number', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: targetPhone,
          network,
          checkEligibility: network === 'MTN',
          forceRefresh,
          userEmail: user?.email
        }),
        signal: controller.signal
      });
      clearTimeout(timeoutHandle);
      const data: NumberVerificationResult = await res.json();

      if (network === 'MTN' && clean10 && data?.dataMartVerification) {
        if (data.dataMartVerification.accepted && data.dataMartVerification.apiStatus === 'success') {
          saveVerifiedMtnNumber(
            clean10,
            'live_gateway',
            auth.currentUser?.uid,
            data.dataMartVerification.verifiedAt
          );
          setSavedVerifiedList(listStoredVerifiedMtnNumbers());
        } else if (forceRefresh && data.dataMartVerification.apiStatus === 'rejected') {
          removeStoredVerifiedMtnNumber(clean10);
          setSavedVerifiedList(listStoredVerifiedMtnNumbers());
        }
      }

      setResult(data);
    } catch (err: any) {
      clearTimeout(timeoutHandle);
      if (timedOut) {
        setError('Verification check exceeded 13s. You can proceed straight to checkout or retry.');
      } else {
        setError(err.message || 'Unable to verify recipient number.');
      }
    } finally {
      setIsChecking(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    await runVerification(phone, false);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-md"
          />
          <motion.div
            initial={{ opacity: 0, y: 48, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 36, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 330, damping: 28 }}
            className="relative z-10 w-full max-w-md bg-white/98 dark:bg-slate-900/98 backdrop-blur-xl rounded-3xl border border-sky-200/80 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#F4FAFC] dark:bg-slate-950/50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-700 text-white flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-extrabold text-slate-950 dark:text-white">
                    Verify Recipient Number
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    7s check + auto-retry (13s max) &amp; saved number lookup
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                aria-label="Close verifier"
                className="p-2 text-slate-500 hover:text-slate-800 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleVerify} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Target Carrier Network
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['MTN', 'Telecel', 'AT'] as MobileNetwork[]).map(net => (
                    <button
                      key={net}
                      type="button"
                      onClick={() => {
                        setNetwork(net);
                        setResult(null);
                        setError(null);
                      }}
                      className={`min-h-[40px] py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        network === net
                          ? 'bg-sky-700 text-white border-sky-700'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {net}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Ghanaian Mobile Number
                </label>
                <div className="relative">
                  <PhoneCall className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setResult(null);
                      setError(null);
                    }}
                    placeholder="e.g. 0241234567"
                    className="w-full pl-10 pr-4 py-2.5 text-sm font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                {!result && normalizeGhana10Digit(phone) && (
                  <div className="mt-2 space-y-1.5">
                    {network === 'MTN' && getStoredVerifiedMtnNumber(normalizeGhana10Digit(phone) || '') && (
                      <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>Already verified &amp; saved — instant checkout ready</span>
                      </div>
                    )}
                    {isLookingUpMomo && !instantMomo ? (
                      <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-cyan-300 text-[11px] flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>Checking registered SIM / MoMo name...</span>
                      </div>
                    ) : instantMomo?.status === 'registered' && instantMomo.registeredName ? (
                      <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-cyan-300 text-[11px] font-semibold flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>Registered SIM Name: {instantMomo.registeredName} ({instantMomo.network})</span>
                      </div>
                    ) : instantMomo?.status === 'not_registered' ? (
                      <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[11px] flex items-center gap-1.5">
                        <Info className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>Not registered with MoMo (checkout still allowed)</span>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>

              {network === 'MTN' && savedVerifiedList.length > 0 && !result && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Saved Verified MTN Numbers ({savedVerifiedList.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {savedVerifiedList.slice(0, 6).map((item) => (
                      <button
                        key={item.normalizedNumber}
                        type="button"
                        onClick={() => {
                          setPhone(item.normalizedNumber);
                          runVerification(item.normalizedNumber, false);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-slate-800 dark:text-slate-200 hover:border-emerald-400 cursor-pointer"
                      >
                        <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        <span>{item.normalizedNumber}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isChecking || !phone.trim()}
                className="w-full min-h-[44px] py-3 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isChecking ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying (7s + auto-retry)...</span>
                  </>
                ) : (
                  <span>Run Number Verification</span>
                )}
              </button>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
                  {error}
                </div>
              )}

              {result && (
                <div
                  className={`p-4 rounded-xl border text-xs space-y-2 ${
                    result.valid && result.matchesSelectedNetwork
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold">
                      {result.valid && result.matchesSelectedNetwork ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      )}
                      <span>
                        {result.valid && result.matchesSelectedNetwork
                          ? (result.storedVerified || result.dataMartVerification?.storedVerified
                            ? `Verified & Saved · ${network} Ready`
                            : result.dataMartVerification?.apiStatus === 'deferred_background'
                            ? `${network} Recipient Number Ready`
                            : `Eligible for ${network} Top-Up`)
                          : 'Number Check Notice'}
                      </span>
                    </div>
                    {network === 'MTN' && result.formattedNumber && (
                      <button
                        type="button"
                        disabled={isChecking}
                        onClick={() => runVerification(result.formattedNumber, true)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold underline hover:opacity-80 disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Re-verify Live</span>
                      </button>
                    )}
                  </div>
                  <div className="font-mono text-[11px] space-y-0.5">
                    <p>Formatted: {result.formattedNumber || phone}</p>
                    <p>Detected Network: {result.detectedNetwork}</p>
                    {typeof result.verificationMs === 'number' && (
                      <p>
                        Speed: {result.storedVerified || result.dataMartVerification?.storedVerified
                          ? 'Instant (Saved Verified)'
                          : `${(result.verificationMs / 1000).toFixed(2)}s live check`}
                      </p>
                    )}
                  </div>
                  {result.momoLookup && (
                    result.momoLookup.status === 'registered' && result.momoLookup.registeredName ? (
                      <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-cyan-300 text-[11px] font-semibold flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>Registered SIM Name: {result.momoLookup.registeredName}</span>
                      </div>
                    ) : result.momoLookup.status === 'not_registered' ? (
                      <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[11px] flex items-center gap-1.5">
                        <Info className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>Not registered with MoMo (checkout still allowed)</span>
                      </div>
                    ) : (
                      <div className="p-2 rounded-lg bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 text-[11px] flex items-center gap-1.5">
                        <Info className="w-3.5 h-3.5 shrink-0" />
                        <span>{result.momoLookup.message || 'SIM MoMo name lookup unavailable right now'}</span>
                      </div>
                    )
                  )}
                  {(result.error || result.dataMartVerification?.gatewayMessage) && (
                    <p className="text-[11px] leading-relaxed opacity-90">
                      {result.error || result.dataMartVerification?.gatewayMessage}
                    </p>
                  )}
                </div>
              )}
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};


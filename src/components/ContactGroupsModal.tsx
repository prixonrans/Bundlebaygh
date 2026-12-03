import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Users,
  Plus,
  Search,
  Trash2,
  Edit3,
  Zap,
  Share2,
  Check,
  Layers,
  Download,
  Upload,
  CheckSquare,
  Square,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { DataBundle, MobileNetwork } from '../types';
import {
  SavedContact,
  DEFAULT_CONTACT_GROUPS,
  getSavedContacts,
  upsertSavedContact,
  deleteSavedContact,
  detectGhanaNetworkFromPhone,
  normalizeGhanaPhone,
  exportContactsJson,
  importContactsJson,
  formatContactsAsBulkLines,
  buildPaymentRequestUrl
} from '../lib/contactsBook';

interface ContactGroupsModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: DataBundle[];
  onQuickBuyContact: (bundle: DataBundle, recipientPhone: string) => void;
  onSendToBulkOrder: (rawBulkText: string) => void;
}

export const ContactGroupsModal: React.FC<ContactGroupsModalProps> = ({
  isOpen,
  onClose,
  products,
  onQuickBuyContact,
  onSendToBulkOrder
}) => {
  const [contacts, setContacts] = useState<SavedContact[]>(() => getSavedContacts());
  const [activeGroup, setActiveGroup] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchGbOverride, setBatchGbOverride] = useState<string>('');

  // Add / Edit form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [networkInput, setNetworkInput] = useState<MobileNetwork>('MTN');
  const [groupInput, setGroupInput] = useState<string>('Family');
  const [customGroupInput, setCustomGroupInput] = useState('');
  const [defaultGbInput, setDefaultGbInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Feedback states
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setContacts(getSavedContacts());
      setStatusNotice(null);
      setFormError(null);
    }
  }, [isOpen]);

  const allGroups = useMemo(() => {
    const custom = contacts.map((c) => c.group).filter(Boolean);
    return Array.from(new Set([...DEFAULT_CONTACT_GROUPS, ...custom]));
  }, [contacts]);

  const filteredContacts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return contacts.filter((c) => {
      if (activeGroup !== 'ALL' && c.group.toLowerCase() !== activeGroup.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        c.network.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q)
      );
    });
  }, [contacts, activeGroup, searchTerm]);

  const resetForm = () => {
    setEditingId(undefined);
    setNameInput('');
    setPhoneInput('');
    setNetworkInput('MTN');
    setGroupInput(activeGroup !== 'ALL' ? activeGroup : 'Family');
    setCustomGroupInput('');
    setDefaultGbInput('');
    setFormError(null);
  };

  const openAddForm = () => {
    resetForm();
    setShowForm(true);
  };

  const openEditForm = (c: SavedContact) => {
    setEditingId(c.id);
    setNameInput(c.name);
    setPhoneInput(c.phone);
    setNetworkInput(c.network);
    if (DEFAULT_CONTACT_GROUPS.includes(c.group as any)) {
      setGroupInput(c.group);
      setCustomGroupInput('');
    } else {
      setGroupInput('__custom__');
      setCustomGroupInput(c.group);
    }
    setDefaultGbInput(c.defaultGb ? String(c.defaultGb) : '');
    setFormError(null);
    setShowForm(true);
  };

  const handlePhoneChange = (val: string) => {
    setPhoneInput(val);
    if (normalizeGhanaPhone(val)) {
      setNetworkInput(detectGhanaNetworkFromPhone(val));
    }
  };

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const resolvedGroup = groupInput === '__custom__' ? customGroupInput.trim() || 'Family' : groupInput;
    const parsedGb = defaultGbInput.trim() ? Number(defaultGbInput.trim()) : undefined;
    if (parsedGb !== undefined && (!Number.isFinite(parsedGb) || parsedGb <= 0)) {
      setFormError('Default GB must be a positive number (e.g. 2 or 10).');
      return;
    }

    const res = upsertSavedContact({
      id: editingId,
      name: nameInput,
      phone: phoneInput,
      network: networkInput,
      group: resolvedGroup,
      defaultGb: parsedGb
    });

    if (!res.ok) {
      setFormError(res.error || 'Could not save contact.');
      return;
    }

    setContacts(res.contacts);
    setShowForm(false);
    resetForm();
    setStatusNotice({
      type: 'success',
      text: editingId ? 'Contact updated.' : 'Contact saved to quick groups.'
    });
  };

  const handleDeleteContact = (id: string) => {
    const next = deleteSavedContact(id);
    setContacts(next);
    setSelectedIds((prev) => prev.filter((item) => item !== id));
  };

  const pickBestBundleForContact = (contact: SavedContact): DataBundle | null => {
    const netBundles = products.filter((p) => p.network === contact.network && p.inStock);
    const pool = netBundles.length > 0 ? netBundles : products.filter((p) => p.network === contact.network);
    if (pool.length === 0) return products[0] || null;
    if (contact.defaultGb) {
      const exact = pool.find((p) => p.volumeGb === contact.defaultGb);
      if (exact) return exact;
      const sortedClosest = [...pool].sort(
        (a, b) => Math.abs(a.volumeGb - contact.defaultGb!) - Math.abs(b.volumeGb - contact.defaultGb!)
      );
      return sortedClosest[0];
    }
    return [...pool].sort((a, b) => a.priceGhs - b.priceGhs)[0];
  };

  const handleCopyRequestLink = (contact: SavedContact) => {
    const bundle = pickBestBundleForContact(contact);
    if (!bundle) return;
    const url = buildPaymentRequestUrl(window.location.origin, {
      bundleId: bundle.id,
      phone: contact.phone,
      from: contact.name
    });
    navigator.clipboard?.writeText(url).then(() => {
      setCopiedId(contact.id);
      setStatusNotice({
        type: 'success',
        text: `Copied payment request link for ${contact.name} (${bundle.name}).`
      });
      setTimeout(() => {
        setCopiedId((prev) => (prev === contact.id ? null : prev));
      }, 2200);
    }).catch(() => {});
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const allVisibleSelected =
    filteredContacts.length > 0 && filteredContacts.every((c) => selectedIds.includes(c.id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredContacts.map((c) => c.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const next = Array.from(new Set([...selectedIds, ...filteredContacts.map((c) => c.id)]));
      setSelectedIds(next);
    }
  };

  const selectedContacts = useMemo(
    () => contacts.filter((c) => selectedIds.includes(c.id)),
    [contacts, selectedIds]
  );

  const handleSendBulk = () => {
    if (selectedContacts.length === 0) return;
    const overrideGb = batchGbOverride.trim() ? Number(batchGbOverride.trim()) : undefined;
    const formatted = formatContactsAsBulkLines(
      selectedContacts,
      overrideGb && Number.isFinite(overrideGb) && overrideGb > 0 ? overrideGb : undefined
    );
    onSendToBulkOrder(formatted);
    onClose();
  };

  const handleExportJson = () => {
    const data = exportContactsJson();
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bundlebay-contacts-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusNotice({ type: 'success', text: 'Contacts exported as JSON backup.' });
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const res = importContactsJson(content);
      if (res.ok) {
        setContacts(res.contacts);
        setStatusNotice({
          type: 'success',
          text: `Imported ${res.importedCount} contact${res.importedCount === 1 ? '' : 's'}.`
        });
      } else {
        setStatusNotice({ type: 'error', text: res.error || 'Import failed.' });
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  const networkDotColor = (net: MobileNetwork) => {
    if (net === 'MTN') return 'bg-yellow-400';
    if (net === 'Telecel') return 'bg-rose-600';
    return 'bg-sky-600';
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-3 sm:p-5 flex items-end sm:items-center justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-md"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="contacts-modal-title"
            initial={{ opacity: 0, y: 44, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 330, damping: 28, mass: 0.85 }}
            className="relative z-20 w-full max-w-2xl bg-white/98 dark:bg-slate-900/98 backdrop-blur-xl rounded-3xl shadow-[0_24px_68px_-14px_rgba(2,132,199,0.28)] dark:shadow-[0_24px_68px_-14px_rgba(0,0,0,0.8)] border border-sky-200/80 dark:border-slate-800 overflow-hidden max-h-[92vh] flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#F4FAFC]/80 dark:bg-slate-950/50 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#0B4F6C] dark:bg-cyan-500 text-white dark:text-slate-950 flex items-center justify-center shadow-xs shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold tracking-wide text-sky-700 dark:text-cyan-400">
                    Address Book &amp; Recipient Groups
                  </span>
                  <h3
                    id="contacts-modal-title"
                    className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white leading-tight"
                  >
                    Contacts &amp; Quick Groups
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close contacts book"
                className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4">
              {statusNotice && (
                <div
                  className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                    statusNotice.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  <span>{statusNotice.text}</span>
                  <button
                    type="button"
                    onClick={() => setStatusNotice(null)}
                    className="text-current opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Top Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search name, phone, carrier..."
                    className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-sky-200/80 dark:border-slate-700 bg-[#F4FAFC] dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    disabled={contacts.length === 0}
                    title="Export JSON backup"
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Backup</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Import JSON backup"
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Restore</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportFile}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => (showForm ? setShowForm(false) : openAddForm())}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-[var(--theme-accent)] hover:bg-[var(--theme-accent-hover)] text-white shadow-xs cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showForm ? 'Cancel' : 'Add Contact'}</span>
                  </button>
                </div>
              </div>

              {/* Group Filter Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setActiveGroup('ALL')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    activeGroup === 'ALL'
                      ? 'bg-[#0B4F6C] text-white dark:bg-cyan-500 dark:text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  All ({contacts.length})
                </button>
                {allGroups.map((grp) => {
                  const count = contacts.filter((c) => c.group.toLowerCase() === grp.toLowerCase()).length;
                  const active = activeGroup.toLowerCase() === grp.toLowerCase();
                  return (
                    <button
                      key={grp}
                      type="button"
                      onClick={() => setActiveGroup(grp)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0B4F6C] text-white dark:bg-cyan-500 dark:text-slate-950'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {grp} ({count})
                    </button>
                  );
                })}
              </div>

              {/* Add / Edit Contact Form */}
              <AnimatePresence>
                {showForm && (
                  <motion.form
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    onSubmit={handleSaveContact}
                    className="p-4 rounded-2xl bg-[#F4FAFC] dark:bg-slate-800/70 border border-sky-200 dark:border-slate-700 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                        {editingId ? 'Edit Saved Recipient' : 'New Saved Recipient'}
                      </h4>
                      <button
                        type="button"
                        onClick={() => {
                          setShowForm(false);
                          resetForm();
                        }}
                        className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                      >
                        Close
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Contact Name / Nickname
                        </label>
                        <input
                          type="text"
                          required
                          value={nameInput}
                          onChange={(e) => setNameInput(e.target.value)}
                          placeholder="e.g. Mum, Kwame Shop"
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Ghanaian Phone Number
                        </label>
                        <input
                          type="tel"
                          required
                          value={phoneInput}
                          onChange={(e) => handlePhoneChange(e.target.value)}
                          placeholder="024XXXXXXX"
                          className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Carrier Network
                        </label>
                        <select
                          value={networkInput}
                          onChange={(e) => setNetworkInput(e.target.value as MobileNetwork)}
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                        >
                          <option value="MTN">MTN Ghana</option>
                          <option value="Telecel">Telecel Ghana</option>
                          <option value="AT">AT (AirtelTigo)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Group Tag
                        </label>
                        <div className="flex gap-2">
                          <select
                            value={groupInput}
                            onChange={(e) => setGroupInput(e.target.value)}
                            className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                          >
                            {DEFAULT_CONTACT_GROUPS.map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))}
                            <option value="__custom__">Custom group...</option>
                          </select>
                          {groupInput === '__custom__' && (
                            <input
                              type="text"
                              value={customGroupInput}
                              onChange={(e) => setCustomGroupInput(e.target.value)}
                              placeholder="Group name"
                              className="w-28 px-2.5 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                            />
                          )}
                        </div>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Default Bundle Size in GB (Optional — used for Quick Buy &amp; Bulk Presets)
                        </label>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={defaultGbInput}
                          onChange={(e) => setDefaultGbInput(e.target.value)}
                          placeholder="e.g. 2 or 10 (optional)"
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    {formError && (
                      <div className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{formError}</span>
                      </div>
                    )}

                    <div className="flex justify-end gap-2">
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-semibold rounded-xl bg-sky-700 hover:bg-sky-800 text-white cursor-pointer"
                      >
                        {editingId ? 'Update Contact' : 'Save Contact'}
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>

              {/* Multi-Select & Bulk Action Strip */}
              {filteredContacts.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 text-xs">
                  <button
                    type="button"
                    onClick={toggleSelectAllVisible}
                    className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300 hover:text-sky-700 dark:hover:text-cyan-400 cursor-pointer"
                  >
                    {allVisibleSelected ? (
                      <CheckSquare className="w-4 h-4 text-sky-600 dark:text-cyan-400" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400" />
                    )}
                    <span>{allVisibleSelected ? 'Deselect Shown' : `Select Shown (${filteredContacts.length})`}</span>
                  </button>

                  {selectedContacts.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={batchGbOverride}
                        onChange={(e) => setBatchGbOverride(e.target.value)}
                        placeholder="All GB (opt)"
                        title="Optional GB size override for all selected contacts"
                        className="w-24 px-2 py-1 text-[11px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={handleSendBulk}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--theme-accent)] hover:bg-[var(--theme-accent-hover)] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>Send {selectedContacts.length} to Bulk Order</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Contacts List */}
              {filteredContacts.length === 0 ? (
                <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-sky-200 dark:border-slate-700 bg-[#F4FAFC]/60 dark:bg-slate-800/30 space-y-2.5">
                  <Users className="w-8 h-8 mx-auto text-sky-600/60 dark:text-cyan-400/60" />
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {contacts.length === 0 ? 'No saved contacts yet' : 'No contacts match this filter'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    Save family members, friends, staff, or repeat customers to top them up in one tap or dispatch a whole group in Bulk Order.
                  </p>
                  {contacts.length === 0 && (
                    <button
                      type="button"
                      onClick={openAddForm}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-sky-700 hover:bg-sky-800 text-white cursor-pointer mt-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add First Contact</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-sky-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/60 overflow-hidden">
                  {filteredContacts.map((contact) => {
                    const isChecked = selectedIds.includes(contact.id);
                    const matchedBundle = pickBestBundleForContact(contact);
                    return (
                      <div
                        key={contact.id}
                        className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                          isChecked ? 'bg-sky-50/70 dark:bg-sky-950/30' : 'hover:bg-slate-50/70 dark:hover:bg-slate-900/60'
                        }`}
                      >
                        <div className="flex items-start sm:items-center gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() => toggleSelect(contact.id)}
                            aria-label={`Select ${contact.name}`}
                            className="mt-0.5 sm:mt-0 text-slate-400 hover:text-sky-600 cursor-pointer shrink-0"
                          >
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-sky-600 dark:text-cyan-400" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>

                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-xs sm:text-sm text-slate-950 dark:text-white truncate">
                                {contact.name}
                              </span>
                              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                · {contact.group}
                              </span>
                              {contact.defaultGb && (
                                <span className="text-[11px] font-semibold text-sky-700 dark:text-cyan-400 tabular-nums">
                                  · {contact.defaultGb} GB
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${networkDotColor(contact.network)}`} />
                              <span className="font-mono font-semibold tabular-nums">{contact.phone}</span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                ({contact.network})
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                          {matchedBundle && (
                            <button
                              type="button"
                              onClick={() => {
                                onQuickBuyContact(matchedBundle, contact.phone);
                                onClose();
                              }}
                              title={`Buy ${matchedBundle.name} for ${contact.name}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg bg-[#0B4F6C] hover:bg-[#073B4C] text-white cursor-pointer whitespace-nowrap"
                            >
                              <Zap className="w-3 h-3" />
                              <span>Quick Buy</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleCopyRequestLink(contact)}
                            title="Copy Ask-Someone-To-Pay link"
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold rounded-lg border border-sky-200 dark:border-slate-700 text-sky-700 dark:text-cyan-300 hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                          >
                            {copiedId === contact.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-500" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Share2 className="w-3 h-3" />
                                <span className="hidden sm:inline">Request Link</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditForm(contact)}
                            title="Edit contact"
                            aria-label={`Edit ${contact.name}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-sky-700 dark:hover:text-cyan-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteContact(contact.id)}
                            title="Delete contact"
                            aria-label={`Delete ${contact.name}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

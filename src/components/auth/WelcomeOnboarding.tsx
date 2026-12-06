import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  Check,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { extractReadableError, useHomeBase } from '../../context/HomeBaseContext';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/GlassPrimitives';

export const WelcomeOnboarding: React.FC = () => {
  const {
    mode,
    authUser,
    pendingInvites,
    signInWithGoogle,
    enterPreviewMode,
    completeOnboarding,
    acceptInvite,
    joinHouseholdByCode,
    refreshPendingInvites,
    signOutUser,
    pushToast,
  } = useHomeBase();

  const [onboardingTab, setOnboardingTab] = useState<'create' | 'join'>(
    pendingInvites.length > 0 ? 'join' : 'create'
  );
  const [step, setStep] = useState<number>(1);

  useEffect(() => {
    if (pendingInvites.length > 0) {
      setOnboardingTab('join');
    }
  }, [pendingInvites.length]);

  const hasInviteUrlParam = (() => {
    try {
      const p = new URLSearchParams(window.location.search);
      return Boolean(p.get('invite') || sessionStorage.getItem('homebase_pending_invite_code'));
    } catch {
      return false;
    }
  })();
  const [householdName, setHouseholdName] = useState('Our Family Home');
  const [groceryBudget, setGroceryBudget] = useState('100000');
  const [loadStarter, setLoadStarter] = useState(true);
  const [invites, setInvites] = useState<Array<{ email: string; displayName: string; role: 'member' | 'staff' }>>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<'member' | 'staff'>('member');
  const [submitting, setSubmitting] = useState(false);
  const [acceptingInviteId, setAcceptingInviteId] = useState<string | null>(null);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joiningByCode, setJoiningByCode] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (mode === 'loading') {
    return (
      <div className="min-h-screen liquid-canvas flex items-center justify-center">
        <div className="glass-panel rounded-3xl px-8 py-7 text-center space-y-3">
          <div className="h-10 w-10 rounded-2xl bg-[var(--hb-accent-soft)] border border-[var(--hb-accent)]/25 mx-auto flex items-center justify-center">
            <div className="h-4 w-4 rounded-full border-2 border-[var(--hb-accent)] border-t-transparent animate-spin" />
          </div>
          <p className="text-sm font-medium text-[#556070] dark:text-[#98A3B3]">Preparing HomeBase...</p>
        </div>
      </div>
    );
  }

  if (mode === 'welcome') {
    return (
      <div className="min-h-screen liquid-canvas text-[#0E131B] dark:text-[#F4F6FA] flex flex-col">
        {/* Clean 3-Zone Floating Glass Header */}
        <header className="px-4 sm:px-8 lg:px-12 pt-4">
          <div className="max-w-7xl mx-auto h-[60px] rounded-2xl glass-dock px-5 flex items-center justify-between gap-8">
            <span className="font-display text-xl font-bold tracking-tight whitespace-nowrap shrink-0">
              HomeBase
            </span>
            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#556070] dark:text-[#98A3B3]">
              <span className="whitespace-nowrap">Kitchen Inventory</span>
              <span className="whitespace-nowrap">AI Vision Scanner</span>
              <span className="whitespace-nowrap">Shopping Sync</span>
              <span className="whitespace-nowrap">Naira Ledger</span>
            </nav>
            <Button size="sm" onClick={signInWithGoogle}>
              Sign in with Google
            </Button>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 lg:px-12 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex flex-col justify-center space-y-8"
          >
            <div className="space-y-4">
              {hasInviteUrlParam && (
                <div className="rounded-2xl glass-subtle border border-[var(--hb-accent)]/35 p-3.5 text-xs text-[#0E131B] dark:text-[#F4F6FA] flex items-center gap-2.5">
                  <KeyRound className="h-4 w-4 text-[var(--hb-accent)] shrink-0" />
                  <span>
                    You opened a <strong>Join Family</strong> invitation link. Sign in with your invited Google email to accept and enter the household.
                  </span>
                </div>
              )}
              <p className="text-xs font-mono tracking-widest text-[var(--hb-accent)] uppercase">
                Spatial Household Operating System
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-bold leading-[1.08] tracking-tight text-[#0E131B] dark:text-[#F4F6FA]">
                One fluid glass workspace for your kitchen and family budget.
              </h1>
              <p className="text-base text-[#4B5565] dark:text-[#A5B0C0] leading-relaxed max-w-xl">
                Track every staple in your pantry, capture shelf photos with Hybrid AI Vision and offline OCR before dinner, isolate household staff workflows cleanly, and run family finances in Nigerian Naira (₦).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button size="lg" onClick={signInWithGoogle} icon={<ArrowRight className="h-4 w-4" />}>
                Sign in with Google
              </Button>
              <Button size="lg" variant="outline" onClick={enterPreviewMode}>
                Explore Interactive Preview
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-6 border-t glass-divider">
              <div>
                <p className="font-display text-sm font-semibold">Photo Kitchen Scanner</p>
                <p className="mt-1 text-xs text-[#556070] dark:text-[#98A3B3] leading-relaxed">
                  Spots empty shelves and confirms missing supplies with your team.
                </p>
              </div>
              <div>
                <p className="font-display text-sm font-semibold">Role-Safe Staff View</p>
                <p className="mt-1 text-xs text-[#556070] dark:text-[#98A3B3] leading-relaxed">
                  Household staff scan and queue items without seeing finances.
                </p>
              </div>
              <div>
                <p className="font-display text-sm font-semibold">PocketBudget in ₦</p>
                <p className="mt-1 text-xs text-[#556070] dark:text-[#98A3B3] leading-relaxed">
                  Shopping checkouts automatically restock pantry and update budgets.
                </p>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex"
          >
            <div className="relative w-full rounded-[32px] overflow-hidden glass-panel p-2.5 min-h-[340px] lg:min-h-[510px] flex">
              <div className="relative w-full h-full rounded-[24px] overflow-hidden">
                <img
                  src="/src/assets/images/homebase_pantry_hero_1796509582492.jpg"
                  alt="Sunlit organized modern kitchen pantry with glass jars and cooking oils"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent flex flex-col justify-end p-5 sm:p-6">
                  <div className="rounded-2xl bg-white/15 backdrop-blur-xl border border-white/25 p-4 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]">
                    <p className="text-xs font-mono text-white/85">Live Inventory · Naira Ledger · Family Roles</p>
                    <p className="mt-1 font-display text-lg sm:text-xl font-semibold">
                      From pantry scan to market checkout in one fluid loop.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </main>
      </div>
    );
  }

  // Onboarding for newly signed-in Google user
  const addInviteDraft = () => {
    if (!inviteEmail.trim() || !inviteEmail.includes('@')) return;
    setInvites((prev) => [
      ...prev,
      { email: inviteEmail.trim().toLowerCase(), displayName: inviteName.trim() || inviteEmail.split('@')[0], role: inviteRole },
    ]);
    setInviteEmail('');
    setInviteName('');
  };

  const handleFinish = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await completeOnboarding({
        householdName,
        loadStarterInventory: loadStarter,
        groceryBudgetAmount: Math.max(0, Number(groceryBudget) || 0),
        invites,
      });
    } catch (err) {
      const msg = extractReadableError(err, 'Could not finish household setup. Please try again.');
      setErrorMsg(msg);
      pushToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptInvite = async (inv: (typeof pendingInvites)[number]) => {
    setErrorMsg(null);
    setAcceptingInviteId(inv.id);
    try {
      await acceptInvite(inv);
    } catch (err) {
      const msg = extractReadableError(err, 'Could not accept this invitation. Please try again.');
      setErrorMsg(msg);
      pushToast(msg, 'error');
    } finally {
      setAcceptingInviteId(null);
    }
  };

  const handleJoinWithCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setJoiningByCode(true);
    try {
      await joinHouseholdByCode(joinCodeInput);
    } catch (err) {
      const msg = extractReadableError(err, 'Could not join household using that invite code.');
      setErrorMsg(msg);
      pushToast(msg, 'error');
    } finally {
      setJoiningByCode(false);
    }
  };

  const stepsMeta = [
    { num: 1, title: 'Household Setup' },
    { num: 2, title: 'Family & Staff' },
    { num: 3, title: 'Grocery Budget' },
    { num: 4, title: 'Kitchen Inventory' },
    { num: 5, title: 'Photo Scanner Guide' },
  ];

  return (
    <div className="min-h-screen liquid-canvas text-[#0E131B] dark:text-[#F4F6FA] flex flex-col items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-2xl rounded-[32px] glass-dock p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between gap-4 border-b glass-divider pb-4">
          <div>
            <p className="text-xs font-mono text-[var(--hb-accent)]">
              Welcome, {authUser?.displayName || authUser?.email}
            </p>
            <h1 className="font-display text-2xl font-bold mt-0.5">Set up your HomeBase</h1>
          </div>
          <button
            type="button"
            onClick={signOutUser}
            className="text-xs text-[#556070] hover:text-[#0E131B] dark:text-[#98A3B3] dark:hover:text-[#F4F6FA] cursor-pointer"
          >
            Sign out
          </button>
        </div>

        {authUser && !authUser.emailVerified && (
          <div className="rounded-2xl bg-[#FCEAE8] dark:bg-[#381815] border border-[#C6382B]/25 p-4 flex items-start gap-3 text-xs text-[#9E2A1F] dark:text-[#FCA5A5]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Verified email required</p>
              <p className="mt-0.5">
                Please verify your account email or sign in with a verified Google account to enter the HomeBase workspace.
              </p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl bg-[#FCEAE8] dark:bg-[#381815] border border-[#C6382B]/25 p-4 flex items-start justify-between gap-3 text-xs text-[#9E2A1F] dark:text-[#FCA5A5]">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="Dismiss error"
              className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            layoutId="onboarding-mode"
            value={onboardingTab}
            onChange={setOnboardingTab}
            options={[
              { id: 'create', label: 'Create Household' },
              {
                id: 'join',
                label: pendingInvites.length > 0 ? `Join a Family (${pendingInvites.length})` : 'Join a Family',
              },
            ]}
          />
          {onboardingTab === 'join' && (
            <Button
              size="sm"
              variant="ghost"
              onClick={refreshPendingInvites}
              icon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Check Invites
            </Button>
          )}
        </div>

        {pendingInvites.length > 0 && (
          <div className="rounded-2xl glass-subtle p-4 space-y-3 border border-[var(--hb-accent)]/30">
            <p className="text-sm font-semibold text-[var(--hb-accent)]">
              You have a pending household invitation!
            </p>
            {pendingInvites.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  <p className="font-medium text-[#0E131B] dark:text-[#F4F6FA]">{inv.householdName}</p>
                  <p className="text-[#556070] dark:text-[#98A3B3]">
                    Assigned role: {inv.role === 'staff' ? 'Household Staff' : 'Family Member'}
                  </p>
                </div>
                <Button
                  size="sm"
                  loading={acceptingInviteId === inv.id}
                  onClick={() => handleAcceptInvite(inv)}
                >
                  Accept & Join
                </Button>
              </div>
            ))}
          </div>
        )}

        {onboardingTab === 'join' ? (
          <div className="space-y-5">
            <div className="flex items-start gap-3">
              <div
                className="h-10 w-10 rounded-2xl flex items-center justify-center text-[var(--hb-accent)] shrink-0"
                style={{ background: 'var(--hb-accent-soft)' }}
              >
                <KeyRound className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-lg font-semibold">Join an Existing Family</h2>
                <p className="text-sm text-[#556070] dark:text-[#98A3B3] mt-0.5">
                  Ask your family admin to invite <strong>{authUser?.email}</strong>, or paste the Join Family link or invite code they shared with you.
                </p>
              </div>
            </div>

            {pendingInvites.length === 0 && (
              <div className="rounded-2xl glass-subtle p-4 text-xs text-[#556070] dark:text-[#98A3B3]">
                No pending invitations were found automatically for <strong>{authUser?.email}</strong> yet. Click <strong>Check Invites</strong> after they send one, or paste the code below.
              </div>
            )}

            <form onSubmit={handleJoinWithCode} className="space-y-3">
              <label htmlFor="onboard-join-code" className="block text-xs font-medium">
                Invite Code or Join Link
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="onboard-join-code"
                  type="text"
                  required
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value)}
                  placeholder="Paste https://.../?invite=inv-... or inv-..."
                  className="flex-1 rounded-2xl glass-input px-4 py-2.5 text-sm font-mono"
                />
                <Button type="submit" loading={joiningByCode}>
                  Join Family
                </Button>
              </div>
            </form>
          </div>
        ) : (
        <>

        {/* Step Indicator */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {stepsMeta.map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                step === s.num
                  ? 'bg-[var(--hb-accent)] text-white shadow-xs'
                  : step > s.num
                    ? 'bg-[var(--hb-accent-soft)] text-[var(--hb-accent)]'
                    : 'glass-subtle text-[#556070] dark:text-[#98A3B3]'
              }`}
            >
              {s.num}. {s.title}
            </button>
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold">Name your household</h2>
            <p className="text-sm text-[#556070] dark:text-[#98A3B3]">
              Every family member and household staff account you invite will share this isolated kitchen and budget workspace.
            </p>
            <div>
              <label htmlFor="onboard-hh-name" className="block text-xs font-medium mb-1.5">
                Household Name
              </label>
              <input
                id="onboard-hh-name"
                type="text"
                value={householdName}
                onChange={(e) => setHouseholdName(e.target.value)}
                placeholder="e.g., Adeyemi Family Home"
                className="w-full rounded-2xl glass-input px-4 py-2.5 text-sm"
              />
            </div>
            <div className="rounded-2xl glass-subtle p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium">Primary Currency</p>
                <p className="text-xs text-[#556070] dark:text-[#98A3B3]">Default financial ledger currency</p>
              </div>
              <span className="font-mono text-sm font-semibold text-[var(--hb-accent)]">
                NGN (₦)
              </span>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-[var(--hb-accent)]" />
              <h2 className="font-display text-lg font-semibold">Invite family members & staff (Optional)</h2>
            </div>
            <p className="text-sm text-[#556070] dark:text-[#98A3B3]">
              Family members help manage the kitchen and budgets. Household Staff can only open the Photo Scanner and add confirmed missing items to the shopping list.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="Email address"
                className="rounded-2xl glass-input px-3.5 py-2 text-sm"
              />
              <input
                type="text"
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Name"
                className="rounded-2xl glass-input px-3.5 py-2 text-sm"
              />
              <div className="flex gap-2">
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as 'member' | 'staff')}
                  className="flex-1 rounded-2xl glass-input px-2.5 py-2 text-sm"
                >
                  <option value="member">Family Member</option>
                  <option value="staff">Household Staff</option>
                </select>
                <Button size="sm" variant="secondary" onClick={addInviteDraft} icon={<Plus className="h-4 w-4" />}>
                  Add
                </Button>
              </div>
            </div>
            {invites.length > 0 && (
              <div className="divide-y glass-divider glass-subtle rounded-2xl px-3.5">
                {invites.map((inv, idx) => (
                  <div key={`${inv.email}-${idx}`} className="py-2.5 flex items-center justify-between text-xs">
                    <span>
                      <strong>{inv.displayName}</strong> · {inv.email} ·{' '}
                      <span className="capitalize">{inv.role === 'staff' ? 'Household Staff' : 'Family Member'}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setInvites((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-[#C6382B] hover:underline cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-[var(--hb-accent)]" />
              <h2 className="font-display text-lg font-semibold">Set monthly grocery budget (₦)</h2>
            </div>
            <p className="text-sm text-[#556070] dark:text-[#98A3B3]">
              HomeBase alerts you at 50%, 75%, 90%, and 100% of your grocery limit whenever shopping purchases are completed.
            </p>
            <div>
              <label htmlFor="onboard-budget" className="block text-xs font-medium mb-1.5">
                Monthly Grocery Target (NGN)
              </label>
              <input
                id="onboard-budget"
                type="number"
                min="0"
                step="1000"
                value={groceryBudget}
                onChange={(e) => setGroceryBudget(e.target.value)}
                className="w-full rounded-2xl glass-input px-4 py-2.5 text-sm font-mono"
              />
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-[var(--hb-accent)]" />
              <h2 className="font-display text-lg font-semibold">Initial kitchen inventory</h2>
            </div>
            <p className="text-sm text-[#556070] dark:text-[#98A3B3]">
              Start with a blank pantry or preload 6 common kitchen staples (rice, cooking oil, tomatoes, evaporated milk, spices, bread) to customize right away.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setLoadStarter(true)}
                className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                  loadStarter
                    ? 'border-[var(--hb-accent)] bg-[var(--hb-accent-soft)]'
                    : 'glass-subtle border-transparent'
                }`}
              >
                <p className="text-sm font-semibold">Preload 6 Kitchen Staples</p>
                <p className="mt-1 text-xs text-[#556070] dark:text-[#98A3B3]">
                  Includes Basmati rice, cooking oil, milk, tomatoes, spices & bread.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setLoadStarter(false)}
                className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                  !loadStarter
                    ? 'border-[var(--hb-accent)] bg-[var(--hb-accent-soft)]'
                    : 'glass-subtle border-transparent'
                }`}
              >
                <p className="text-sm font-semibold">Start with Empty Kitchen</p>
                <p className="mt-1 text-xs text-[#556070] dark:text-[#98A3B3]">
                  Add every item manually or scan your pantry shelves first.
                </p>
              </button>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Camera className="h-5 w-5 text-[var(--hb-accent)]" />
              <h2 className="font-display text-lg font-semibold">How the Photo Kitchen Scanner works</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <img
                src="/src/assets/images/homebase_scanner_guide_1796509583024.jpg"
                alt="Overhead organized kitchen ingredients ready for scanning"
                referrerPolicy="no-referrer"
                className="rounded-2xl w-full h-44 object-cover"
              />
              <ul className="space-y-2.5 text-xs text-[#4B5565] dark:text-[#A5B0C0]">
                <li className="flex items-start gap-2">
                  <Check className="h-4 w-4 text-[var(--hb-accent)] shrink-0 mt-0.5" />
                  <span>Photograph a pantry shelf or upload an image anytime—with instant offline OCR fallback if offline.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-4 w-4 text-[var(--hb-accent)] shrink-0 mt-0.5" />
                  <span>Hybrid AI Vision & local OCR match visible labels against your recorded kitchen stock.</span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="h-4 w-4 text-[var(--hb-accent)] shrink-0 mt-0.5" />
                  <span>Nothing is added to the shopping list without human confirmation.</span>
                </li>
              </ul>
            </div>
          </div>
        )}

        <div className="pt-4 border-t glass-divider flex items-center justify-between gap-3">
          <div>
            {step > 1 && (
              <Button variant="ghost" onClick={() => setStep((s) => s - 1)}>
                Back
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {step >= 2 && step < 5 && (
              <Button variant="ghost" onClick={() => setStep((s) => s + 1)}>
                Skip
              </Button>
            )}
            {step < 5 ? (
              <Button
                onClick={() => {
                  if (step === 2 && inviteEmail.trim()) {
                    if (!inviteEmail.includes('@')) {
                      setErrorMsg('Please enter a valid email address or clear the invite field before continuing.');
                      return;
                    }
                    addInviteDraft();
                  }
                  setErrorMsg(null);
                  setStep((s) => s + 1);
                }}
                disabled={step === 1 && !householdName.trim()}
              >
                Continue
              </Button>
            ) : (
              <Button loading={submitting} onClick={handleFinish}>
                Enter HomeBase Dashboard
              </Button>
            )}
          </div>
        </div>
        </>
        )}
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Globe,
  LogOut,
  Moon,
  Palette,
  ShieldCheck,
  Sliders,
  Sun,
} from 'lucide-react';
import { useHomeBase } from '../../context/HomeBaseContext';
import type { AccentColor, CurrencyCode, DateFormatOption, ThemeMode } from '../../types/homebase';
import { Button } from '../ui/Button';

const ACCENT_OPTIONS: Array<{ id: AccentColor; label: string; swatch: string }> = [
  { id: 'moss', label: 'Botanical Moss', swatch: '#15614B' },
  { id: 'slate', label: 'Deep Slate', swatch: '#1D4F91' },
  { id: 'ochre', label: 'Roasted Ochre', swatch: '#9E5314' },
  { id: 'plum', label: 'Fig Plum', swatch: '#683378' },
];

const THRESHOLD_OPTIONS = [50, 75, 90, 100];

export const SettingsView: React.FC = () => {
  const {
    household,
    currentMember,
    isAdmin,
    isStaff,
    isCloudMode,
    updateHouseholdSettings,
    signInWithGoogle,
    signOutUser,
  } = useHomeBase();

  const [name, setName] = useState(household?.name || '');
  const [currency, setCurrency] = useState<CurrencyCode>(household?.currency || 'NGN');
  const [dateFormat, setDateFormat] = useState<DateFormatOption>(household?.dateFormat || 'DD/MM/YYYY');
  const [language, setLanguage] = useState(household?.language || 'English (Nigeria)');
  const [thresholds, setThresholds] = useState<number[]>(household?.budgetAlertThresholds || [50, 75, 90, 100]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!household) return;
    setName(household.name);
    setCurrency(household.currency);
    setDateFormat(household.dateFormat);
    setLanguage(household.language);
    setThresholds(household.budgetAlertThresholds || [50, 75, 90, 100]);
  }, [household]);

  if (isStaff || !household) {
    return null;
  }

  const canEditHousehold = isAdmin || !isCloudMode;

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateHouseholdSettings({
        name: name.trim() || household.name,
        currency,
        dateFormat,
        language,
        budgetAlertThresholds: thresholds,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleThemeChange = async (nextTheme: ThemeMode) => {
    await updateHouseholdSettings({ theme: nextTheme });
  };

  const handleAccentChange = async (accentColor: AccentColor) => {
    await updateHouseholdSettings({ accentColor });
  };

  const toggleThreshold = (val: number) => {
    setThresholds((prev) =>
      prev.includes(val) ? prev.filter((item) => item !== val) : [...prev, val].sort((a, b) => a - b)
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#556070] dark:text-[#98A3B3]">
          Workspace Preferences
        </p>
        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E131B] dark:text-[#F4F6FA] mt-0.5">
          Household Settings
        </h2>
        <p className="text-sm text-[#556070] dark:text-[#98A3B3] mt-1">
          Configure currency defaults, date formatting, appearance themes, and budget alert thresholds.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* General & Regional Form */}
        <form
          onSubmit={handleSaveGeneral}
          className="lg:col-span-2 rounded-[28px] glass-panel p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b glass-divider">
            <div className="flex items-center gap-2.5">
              <Globe className="h-4 w-4 text-[var(--hb-accent)]" />
              <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
                General & Regional Defaults
              </h3>
            </div>
            {!canEditHousehold && (
              <span className="text-xs text-[#556070] dark:text-[#98A3B3]">Admin only</span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="settings-household-name" className="block text-xs font-medium mb-1">
                Household Name
              </label>
              <input
                id="settings-household-name"
                type="text"
                disabled={!canEditHousehold}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="settings-currency" className="block text-xs font-medium mb-1">
                Primary Currency
              </label>
              <select
                id="settings-currency"
                disabled={!canEditHousehold}
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm disabled:opacity-60"
              >
                <option value="NGN">Nigerian Naira (₦ / NGN)</option>
                <option value="USD">US Dollar ($ / USD)</option>
                <option value="GBP">British Pound (£ / GBP)</option>
                <option value="EUR">Euro (€ / EUR)</option>
              </select>
            </div>

            <div>
              <label htmlFor="settings-date-format" className="block text-xs font-medium mb-1">
                Date Format
              </label>
              <select
                id="settings-date-format"
                disabled={!canEditHousehold}
                value={dateFormat}
                onChange={(e) => setDateFormat(e.target.value as DateFormatOption)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm disabled:opacity-60"
              >
                <option value="DD/MM/YYYY">DD/MM/YYYY (e.g. 05/12/2026)</option>
                <option value="MM/DD/YYYY">MM/DD/YYYY (e.g. 12/05/2026)</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD (e.g. 2026-12-05)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="settings-language" className="block text-xs font-medium mb-1">
                Language & Locale
              </label>
              <select
                id="settings-language"
                disabled={!canEditHousehold}
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-2xl glass-input px-3.5 py-2.5 text-sm disabled:opacity-60"
              >
                <option value="English (Nigeria)">English (Nigeria)</option>
                <option value="English (UK)">English (UK)</option>
                <option value="English (US)">English (US)</option>
              </select>
            </div>
          </div>

          <div className="pt-3 border-t glass-divider">
            <div className="flex items-center gap-2 mb-2.5">
              <Sliders className="h-4 w-4 text-[var(--hb-accent)]" />
              <p className="text-xs font-semibold uppercase tracking-wider text-[#556070] dark:text-[#98A3B3]">
                Budget Utilization Alert Thresholds
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {THRESHOLD_OPTIONS.map((t) => {
                const active = thresholds.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    disabled={!canEditHousehold}
                    onClick={() => toggleThreshold(t)}
                    className={`min-h-[36px] px-3.5 rounded-2xl text-xs font-mono font-medium transition-all cursor-pointer disabled:opacity-60 ${
                      active
                        ? 'bg-[var(--hb-accent)] text-white shadow-[0_6px_14px_-6px_var(--hb-accent)]'
                        : 'glass-subtle text-[#556070] dark:text-[#98A3B3]'
                    }`}
                  >
                    {t}%
                  </button>
                );
              })}
            </div>
          </div>

          {canEditHousehold && (
            <div className="flex justify-end pt-2">
              <Button type="submit" loading={saving}>
                Save Household Settings
              </Button>
            </div>
          )}
        </form>

        {/* Right Column: Appearance & Session */}
        <div className="space-y-6">
          <section className="rounded-[28px] glass-panel p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-[var(--hb-accent)]" />
              <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
                Appearance & Theme
              </h3>
            </div>

            <div>
              <p className="text-xs font-medium text-[#556070] dark:text-[#98A3B3] mb-2">Display Mode</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleThemeChange('light')}
                  className={`min-h-[42px] rounded-2xl px-3 flex items-center justify-center gap-2 text-xs font-medium cursor-pointer transition-all ${
                    household.theme === 'light'
                      ? 'bg-white text-[#0E131B] ring-2 ring-[var(--hb-accent)] shadow-xs'
                      : 'glass-subtle text-[#556070] dark:text-[#98A3B3]'
                  }`}
                >
                  <Sun className="h-4 w-4" />
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => handleThemeChange('dark')}
                  className={`min-h-[42px] rounded-2xl px-3 flex items-center justify-center gap-2 text-xs font-medium cursor-pointer transition-all ${
                    household.theme === 'dark'
                      ? 'bg-white/15 text-[#F4F6FA] ring-2 ring-[var(--hb-accent)] shadow-xs'
                      : 'glass-subtle text-[#556070] dark:text-[#98A3B3]'
                  }`}
                >
                  <Moon className="h-4 w-4" />
                  Dark
                </button>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[#556070] dark:text-[#98A3B3] mb-2">Accent Palette</p>
              <div className="grid grid-cols-2 gap-2">
                {ACCENT_OPTIONS.map((opt) => {
                  const active = household.accentColor === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleAccentChange(opt.id)}
                      className={`min-h-[40px] rounded-2xl px-3 flex items-center justify-between text-xs font-medium cursor-pointer transition-all ${
                        active
                          ? 'glass-panel ring-2 ring-[var(--hb-accent)]'
                          : 'glass-subtle text-[#556070] dark:text-[#98A3B3]'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span
                          className="h-3.5 w-3.5 rounded-full shrink-0 ring-1 ring-black/10"
                          style={{ backgroundColor: opt.swatch }}
                        />
                        <span className="truncate">{opt.label}</span>
                      </span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--hb-accent)]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="rounded-[28px] glass-panel p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-[var(--hb-accent)]" />
              <h3 className="font-display text-base font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
                Account & Cloud Sync
              </h3>
            </div>

            <div className="rounded-2xl glass-subtle p-3.5 space-y-1">
              <p className="text-xs font-semibold text-[#0E131B] dark:text-[#F4F6FA]">
                {currentMember?.displayName}
              </p>
              <p className="text-xs text-[#556070] dark:text-[#98A3B3]">{currentMember?.email}</p>
              <p className="text-[11px] font-mono text-[var(--hb-accent)] pt-1">
                {isCloudMode ? 'Firebase Cloud Sync Active' : 'Local Interactive Preview'}
              </p>
            </div>

            <div className="space-y-2">
              {!isCloudMode && (
                <Button className="w-full" onClick={signInWithGoogle}>
                  Connect Google Cloud Account
                </Button>
              )}
              <Button
                variant="outline"
                className="w-full"
                onClick={signOutUser}
                icon={<LogOut className="h-4 w-4" />}
              >
                {isCloudMode ? 'Sign Out' : 'Exit Preview Workspace'}
              </Button>
            </div>
          </section>

          <section className="rounded-2xl glass-subtle p-4 flex items-start gap-3">
            <ShieldCheck className="h-4 w-4 text-[var(--hb-accent)] shrink-0 mt-0.5" />
            <p className="text-xs text-[#556070] dark:text-[#98A3B3] leading-relaxed">
              Kitchen inventory, family finances, and staff accounts are protected by role-scoped Firestore rules.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};

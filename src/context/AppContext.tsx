import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, User, signOut } from 'firebase/auth';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/firebase';
import {
  DEFAULT_PLATFORM_SETTINGS,
  DEFAULT_PRICING_CONFIG,
  DEFAULT_VOICE_PROFILES,
} from '../data/catalog';
import {
  ensureUserProfile,
  fetchAdminRecordByEmail,
  loadPlatformSettings,
  loadPricingConfig,
  loadVoiceProfiles,
} from '../services/firestoreService';
import {
  AdminPermissions,
  AdminRecord,
  Language,
  PlatformSettings,
  PricingConfig,
  UserProfile,
  VoiceProfileConfig,
} from '../types/sheelati';

export interface SystemStatus {
  gemini: { configured: boolean; model: string };
  musicProvider: { id: string; name: string; mode: 'demo' | 'live'; externalConfigured: boolean };
  paymentProvider: { mode: 'demo' | 'live'; gateways: string[]; currency: string };
  videoProvider: { id: string; name: string; status: 'coming_soon' | 'configured' };
}

const FULL_PERMISSIONS: AdminPermissions = {
  manageUsers: true,
  manageOrders: true,
  managePricing: true,
  managePromos: true,
  manageProviders: true,
  manageVoices: true,
  viewLogs: true,
};

const NO_PERMISSIONS: AdminPermissions = {
  manageUsers: false,
  manageOrders: false,
  managePricing: false,
  managePromos: false,
  manageProviders: false,
  manageVoices: false,
  viewLogs: false,
};

interface AppContextValue {
  user: User | null;
  profile: UserProfile | null;
  adminRecord: AdminRecord | null;
  adminPermissions: AdminPermissions;
  authReady: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  pricing: PricingConfig;
  voices: VoiceProfileConfig[];
  platformSettings: PlatformSettings;
  systemStatus: SystemStatus | null;
  refreshSettings: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
  toast: { message: string; type: 'info' | 'success' | 'error' } | null;
  showToast: (message: string, type?: 'info' | 'success' | 'error') => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [adminRecord, setAdminRecord] = useState<AdminRecord | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [lang, setLangState] = useState<Language>('ar');
  const [pricing, setPricing] = useState<PricingConfig>(DEFAULT_PRICING_CONFIG);
  const [voices, setVoices] = useState<VoiceProfileConfig[]>(DEFAULT_VOICE_PROFILES);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'info' | 'success' | 'error' } | null>(null);

  const showToast = useCallback((message: string, type: 'info' | 'success' | 'error' = 'info') => {
    setToast({ message, type });
    window.setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 4200);
  }, []);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    document.documentElement.lang = next;
    document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'ar' ? 'en' : 'ar');
  }, [lang, setLang]);

  const refreshSettings = useCallback(async () => {
    const [p, v, s] = await Promise.all([
      loadPricingConfig(),
      loadVoiceProfiles(),
      loadPlatformSettings(),
    ]);
    setPricing(p);
    setVoices(v);
    setPlatformSettings(s);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const [prof, adm] = await Promise.all([
        ensureUserProfile({
          uid: auth.currentUser.uid,
          email: auth.currentUser.email || '',
          displayName: auth.currentUser.displayName || '',
        }),
        auth.currentUser.emailVerified && auth.currentUser.email
          ? fetchAdminRecordByEmail(auth.currentUser.email)
          : Promise.resolve(null),
      ]);
      setProfile(prof);
      setAdminRecord(adm && adm.active ? adm : null);
    } catch (err) {
      console.error('Failed to refresh user profile:', err);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    refreshSettings();
    fetch('/api/system/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setSystemStatus(data);
      })
      .catch(() => {});
  }, [refreshSettings]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          const [prof, adm] = await Promise.all([
            ensureUserProfile({
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              displayName: firebaseUser.displayName || '',
            }),
            firebaseUser.emailVerified && firebaseUser.email
              ? fetchAdminRecordByEmail(firebaseUser.email)
              : Promise.resolve(null),
          ]);
          setProfile(prof);
          setAdminRecord(adm && adm.active ? adm : null);
        } catch (err) {
          console.error('Profile bootstrap error:', err);
          setProfile({
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'مستخدم',
            email: firebaseUser.email || '',
            role:
              firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
              firebaseUser.emailVerified
                ? 'super_admin'
                : 'user',
            credits: DEFAULT_PRICING_CONFIG.freeTrialCredits,
          });
          setAdminRecord(null);
        }
      } else {
        setProfile(null);
        setAdminRecord(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setAdminRecord(null);
    showToast(lang === 'ar' ? 'تم تسجيل الخروج بنجاح' : 'Signed out successfully', 'info');
  }, [lang, showToast]);

  const isSuperAdmin = Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );

  const isAdmin = Boolean(
    isSuperAdmin || (user?.emailVerified && adminRecord && adminRecord.active)
  );

  const adminPermissions: AdminPermissions = isSuperAdmin
    ? FULL_PERMISSIONS
    : adminRecord?.active
    ? adminRecord.permissions
    : NO_PERMISSIONS;

  return (
    <AppContext.Provider
      value={{
        user,
        profile,
        adminRecord,
        adminPermissions,
        authReady,
        isAdmin,
        isSuperAdmin,
        lang,
        setLang,
        toggleLang,
        pricing,
        voices,
        platformSettings,
        systemStatus,
        refreshSettings,
        refreshProfile,
        logout,
        toast,
        showToast,
      }}
    >
      {children}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-24 z-50 max-w-md px-5 py-3.5 rounded-xl border text-sm font-medium shadow-2xl transition-all ${
            lang === 'ar' ? 'left-5' : 'right-5'
          } ${
            toast.type === 'error'
              ? 'bg-[#1D1215] border-red-500/40 text-red-200'
              : toast.type === 'success'
              ? 'bg-[#141A15] border-[#D4A853]/50 text-[#F5F2EB]'
              : 'bg-[#181B24] border-[#262A36] text-[#F5F2EB]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

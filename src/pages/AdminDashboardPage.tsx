import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import {
  Activity,
  BarChart3,
  Cpu,
  Heart,
  Home,
  Lock,
  LogOut,
  Menu,
  Mic2,
  Music,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Save,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { AdminMusicEnginePanel } from '../components/AdminMusicEnginePanel';
import { useApp } from '../context/AppContext';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL, googleProvider } from '../lib/firebase';
import { authFetch } from '../lib/authFetch';
import {
  addInvitedAdmin,
  adminUpdateUser,
  fetchAdminAnalyticsData,
  isValidGmailAddress,
  MAX_INVITED_ADMINS,
  removeInvitedAdmin,
  saveAdminSetting,
  updateInvitedAdmin,
} from '../services/firestoreService';
import {
  AdminPermissions,
  AdminRecord,
  PlatformSettings,
  UserProfile,
  UserRole,
} from '../types/sheelati';

interface AdminDashboardPageProps {
  navigate: (to: string) => void;
}

type AdminTab = 'overview' | 'production_jobs' | 'voices' | 'providers' | 'users' | 'admins';

interface ProductionJobRow {
  jobId: string;
  ownerId: string;
  studioType: 'shayla' | 'song' | 'zaffa';
  subGenre: string;
  title: string;
  providerId: string;
  providerName: string;
  actualClassification: string;
  isTrueSinging: boolean;
  voiceProfileId: string;
  dialect: string;
  maqam: string;
  bpm: number;
  durationSec: number;
  status: string;
  selectedVariant?: 'A' | 'B' | 'C';
  estimatedCostUsd: number;
  actualCostUsd: number;
  createdAt: string;
}

interface CatalogVoiceRow {
  voiceId: string;
  displayNameAr: string;
  displayNameEn: string;
  gender: string;
  ageCharacter: string;
  dialectSpecialtyAr: string;
  performanceStyleAr: string;
  supportedStudios: string[];
  identityPreservationSupported: boolean;
  isRealArtistImpersonation: boolean;
  availabilityStatus: string;
}

interface AdminDataset {
  users: UserProfile[];
  admins: AdminRecord[];
}

const ROLE_PRESET_PERMISSIONS: Record<'admin' | 'support' | 'finance', AdminPermissions> = {
  admin: {
    manageUsers: true,
    manageOrders: true,
    managePricing: true,
    managePromos: true,
    manageProviders: true,
    manageVoices: true,
    viewLogs: true,
  },
  support: {
    manageUsers: true,
    manageOrders: false,
    managePricing: false,
    managePromos: false,
    manageProviders: false,
    manageVoices: false,
    viewLogs: true,
  },
  finance: {
    manageUsers: false,
    manageOrders: true,
    managePricing: true,
    managePromos: false,
    manageProviders: true,
    manageVoices: false,
    viewLogs: true,
  },
};

const PERMISSION_META: Array<{
  key: keyof AdminPermissions;
  labelAr: string;
  labelEn: string;
}> = [
  { key: 'manageUsers', labelAr: 'إدارة المستخدمين', labelEn: 'Manage Users' },
  { key: 'manageVoices', labelAr: 'مكتبة الأصوات الغنائية', labelEn: 'Vocal Library' },
  { key: 'manageProviders', labelAr: 'مزودو الغناء والصيانة', labelEn: 'Providers & Maintenance' },
  { key: 'viewLogs', labelAr: 'مراقبة مهام الاستوديوهات', labelEn: 'Monitor Studio Jobs' },
];

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({ navigate }) => {
  const {
    user,
    authReady,
    isAdmin,
    isSuperAdmin,
    adminPermissions,
    platformSettings,
    systemStatus,
    lang,
    showToast,
    refreshSettings,
    logout,
  } = useApp();
  const isAr = lang === 'ar';

  const [tab, setTab] = useState<AdminTab>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [data, setData] = useState<AdminDataset | null>(null);
  const [productionJobs, setProductionJobs] = useState<ProductionJobRow[]>([]);
  const [catalogVoices, setCatalogVoices] = useState<CatalogVoiceRow[]>([]);
  const [trueSingingReady, setTrueSingingReady] = useState(false);

  // Filters
  const [jobSearch, setJobSearch] = useState('');
  const [jobStudioFilter, setJobStudioFilter] = useState<'all' | 'shayla' | 'song' | 'zaffa'>('all');
  const [userSearch, setUserSearch] = useState('');

  // Platform settings draft
  const [platformDraft, setPlatformDraft] = useState<PlatformSettings>(platformSettings);

  // Invite Admin Form State (Super Admin Only — Max 10 Gmail Admins)
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'support' | 'finance'>('admin');
  const [invitePerms, setInvitePerms] = useState<AdminPermissions>(ROLE_PRESET_PERMISSIONS.admin);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [confirmRemoveEmail, setConfirmRemoveEmail] = useState<string | null>(null);

  useEffect(() => {
    setPlatformDraft(platformSettings);
  }, [platformSettings]);

  const loadDashboardData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [firestoreRes, jobsRes, catalogRes] = await Promise.all([
        fetchAdminAnalyticsData().catch(() => ({ users: [], admins: [] })),
        authFetch('/api/production/jobs?all=true')
          .then((r) => (r.ok ? r.json() : { jobs: [] }))
          .catch(() => ({ jobs: [] })),
        authFetch('/api/production/catalog?studio=song')
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      setData({
        users: firestoreRes.users || [],
        admins: firestoreRes.admins || [],
      });

      if (Array.isArray(jobsRes?.jobs)) {
        setProductionJobs(jobsRes.jobs);
      }

      if (catalogRes) {
        setCatalogVoices(Array.isArray(catalogRes.voices) ? catalogRes.voices : []);
        setTrueSingingReady(Boolean(catalogRes.registry?.trueSingingReady));
      }
    } catch {
      showToast('تعذر تحميل بيانات لوحة التحكم.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, showToast]);

  useEffect(() => {
    if (isAdmin) {
      loadDashboardData();
    }
  }, [isAdmin, loadDashboardData]);

  const handleAdminGoogleSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast(isAr ? 'تم التحقق من حساب الإدارة بنجاح' : 'Admin account verified', 'success');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code !== 'auth/popup-closed-by-user') {
        showToast(isAr ? 'تعذر تسجيل الدخول عبر Google حالياً' : 'Google sign-in failed', 'error');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSwitchAdminAccount = async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      await signInWithPopup(auth, googleProvider);
    } catch {
      // ignore cancelled popup
    } finally {
      setAuthBusy(false);
    }
  };

  // --- Studio & Jobs Analytics ---
  const studioStats = useMemo(() => {
    const shaylaCount = productionJobs.filter((j) => j.studioType === 'shayla').length;
    const songCount = productionJobs.filter((j) => j.studioType === 'song').length;
    const zaffaCount = productionJobs.filter((j) => j.studioType === 'zaffa').length;
    const totalEstimatedUsd = productionJobs.reduce((acc, j) => acc + (j.estimatedCostUsd || 0), 0);
    const totalActualUsd = productionJobs.reduce((acc, j) => acc + (j.actualCostUsd || 0), 0);
    return {
      total: productionJobs.length,
      shaylaCount,
      songCount,
      zaffaCount,
      totalEstimatedUsd,
      totalActualUsd,
    };
  }, [productionJobs]);

  const filteredJobs = useMemo(() => {
    const q = jobSearch.trim().toLowerCase();
    return productionJobs.filter((j) => {
      if (jobStudioFilter !== 'all' && j.studioType !== jobStudioFilter) return false;
      if (!q) return true;
      return (
        j.title.toLowerCase().includes(q) ||
        j.subGenre.toLowerCase().includes(q) ||
        j.providerId.toLowerCase().includes(q) ||
        j.status.toLowerCase().includes(q)
      );
    });
  }, [productionJobs, jobSearch, jobStudioFilter]);

  const filteredUsers = useMemo(() => {
    if (!data) return [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return data.users;
    return data.users.filter(
      (u) =>
        (u.email || '').toLowerCase().includes(q) ||
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q)
    );
  }, [data, userSearch]);

  const adminsCount = data?.admins.length ?? 0;
  const remainingAdminSlots = Math.max(0, MAX_INVITED_ADMINS - adminsCount);

  const navModules = useMemo(() => {
    const items: Array<{
      id: AdminTab;
      labelAr: string;
      labelEn: string;
      icon: React.FC<{ className?: string }>;
      allowed: boolean;
      badge?: string;
    }> = [
      {
        id: 'overview',
        labelAr: 'نظرة عامة',
        labelEn: 'Overview',
        icon: BarChart3,
        allowed: true,
      },
      {
        id: 'production_jobs',
        labelAr: 'مهام الاستوديوهات الثلاثة',
        labelEn: '3-Studio Jobs',
        icon: Activity,
        allowed: isSuperAdmin || adminPermissions.viewLogs,
        badge: String(productionJobs.length),
      },
      {
        id: 'voices',
        labelAr: 'مكتبة الأصوات الغنائية',
        labelEn: 'Vocal Library',
        icon: Mic2,
        allowed: isSuperAdmin || adminPermissions.manageVoices,
        badge: String(catalogVoices.length || 12),
      },
      {
        id: 'providers',
        labelAr: 'مزودو الغناء والصيانة',
        labelEn: 'Singing Providers',
        icon: Cpu,
        allowed: isSuperAdmin || adminPermissions.manageProviders,
      },
      {
        id: 'users',
        labelAr: 'المستخدمون',
        labelEn: 'Users',
        icon: Users,
        allowed: isSuperAdmin || adminPermissions.manageUsers,
        badge: data ? String(data.users.length) : undefined,
      },
      {
        id: 'admins',
        labelAr: `فريق المدراء (${adminsCount}/${MAX_INVITED_ADMINS})`,
        labelEn: `Admins (${adminsCount}/${MAX_INVITED_ADMINS})`,
        icon: ShieldCheck,
        allowed: true,
      },
    ];
    return items.filter((i) => i.allowed);
  }, [isSuperAdmin, adminPermissions, productionJobs.length, catalogVoices.length, data, adminsCount]);

  // --- Handlers ---
  const handleSavePlatform = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await saveAdminSetting(
        'platform',
        platformDraft as unknown as Record<string, unknown>,
        user.uid
      );
      await refreshSettings();
      showToast('تم حفظ إعدادات المنصة ووضع الصيانة بنجاح.', 'success');
    } catch {
      showToast('تعذر حفظ إعدادات المنصة.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateUser = async (target: UserProfile, patch: Partial<UserProfile>) => {
    try {
      await adminUpdateUser(target.uid, patch);
      setData((prev) =>
        prev
          ? {
              ...prev,
              users: prev.users.map((u) => (u.uid === target.uid ? { ...u, ...patch } : u)),
            }
          : prev
      );
      showToast('تم تحديث بيانات المستخدم.', 'success');
    } catch {
      showToast('تعذر تحديث بيانات المستخدم.', 'error');
    }
  };

  const handleCancelJob = async (jobId: string) => {
    try {
      const res = await authFetch(`/api/production/jobs/${jobId}/cancel`, { method: 'POST' });
      if (!res.ok) throw new Error();
      showToast('تم إلغاء المهمة.', 'info');
      loadDashboardData();
    } catch {
      showToast('تعذر إلغاء المهمة.', 'error');
    }
  };

  const handleInviteAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError(null);
    if (!user || !isSuperAdmin) {
      setInviteError('صلاحية إضافة المدراء حصرية للمدير الرئيسي فقط.');
      return;
    }
    const normalized = inviteEmail.trim().toLowerCase();
    if (!isValidGmailAddress(normalized)) {
      setInviteError('يجب إدخال بريد Gmail صحيح (@gmail.com أو @googlemail.com).');
      return;
    }
    if (normalized === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
      setInviteError('هذا البريد هو المدير الرئيسي للنظام بالفعل.');
      return;
    }
    if (adminsCount >= MAX_INVITED_ADMINS) {
      setInviteError(`تم بلوغ الحد الأقصى المسموح به (${MAX_INVITED_ADMINS} مدراء إضافيين).`);
      return;
    }
    setSaving(true);
    try {
      await addInvitedAdmin({
        email: normalized,
        displayName: inviteName.trim() || normalized.split('@')[0],
        role: inviteRole,
        permissions: invitePerms,
        addedByEmail: user.email || BOOTSTRAPPED_ADMIN_EMAIL,
        addedByUid: user.uid,
      });
      setInviteEmail('');
      setInviteName('');
      setInviteRole('admin');
      setInvitePerms(ROLE_PRESET_PERMISSIONS.admin);
      await loadDashboardData();
      showToast('تمت إضافة المدير الجديد بنجاح.', 'success');
    } catch (err: unknown) {
      setInviteError(err instanceof Error ? err.message : 'تعذر إضافة المدير.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAdminEnabled = async (adm: AdminRecord) => {
    if (!isSuperAdmin) return;
    try {
      await updateInvitedAdmin(adm.id, { active: !adm.active });
      await loadDashboardData();
      showToast(adm.active ? 'تم إيقاف صلاحية المدير.' : 'تم تفعيل صلاحية المدير.', 'success');
    } catch {
      showToast('تعذر تحديث حالة المدير.', 'error');
    }
  };

  const handleRemoveAdmin = async (adminId: string) => {
    if (!isSuperAdmin || !user) return;
    try {
      await removeInvitedAdmin(adminId, user.uid);
      setConfirmRemoveEmail(null);
      await loadDashboardData();
      showToast('تمت إزالة المدير من الفريق.', 'info');
    } catch {
      showToast('تعذر إزالة المدير.', 'error');
    }
  };

  // --- Auth & RBAC Gates ---
  if (!authReady) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center text-sm text-[#A9A295]">
        {isAr ? 'جارٍ التحقق من صلاحيات الإدارة...' : 'Verifying admin session...'}
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-20">
        <div className="rounded-2xl border border-[#262A36] bg-[#12141B] p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-xl bg-[#1A1D27] border border-[#D4A853]/35 flex items-center justify-center mx-auto text-[#D4A853]">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-xl font-bold text-[#F5F2EB]">
              {isAr ? 'بوابة لوحة التحكم' : 'Admin Console Login'}
            </h1>
            <p className="text-xs text-[#A9A295] leading-relaxed">
              {isAr
                ? 'سجّل الدخول بحساب الإدارة المعتمد لإدارة الاستوديوهات الثلاثة ومزودي الغناء الحقيقي والمستخدمين.'
                : 'Sign in with an authorized admin Gmail account to manage the 3 vocal studios, providers, and users.'}
            </p>
          </div>
          <button
            type="button"
            disabled={authBusy}
            onClick={handleAdminGoogleSignIn}
            className="w-full py-3 rounded-xl bg-[#D4A853] hover:bg-[#E2BA66] text-[#0B0C10] font-bold text-sm cursor-pointer disabled:opacity-50"
          >
            {authBusy
              ? isAr
                ? 'جارٍ التحقق...'
                : 'Signing in...'
              : isAr
              ? 'الدخول عبر حساب Google الإداري'
              : 'Sign in with Google Admin'}
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20">
        <div className="rounded-2xl border border-red-500/30 bg-[#12141B] p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-red-400 mx-auto" />
          <h1 className="font-display text-xl font-bold text-[#F5F2EB]">
            {isAr ? 'وصول مقيّد للإدارة فقط' : 'Admin Access Required'}
          </h1>
          <p className="text-xs text-[#A9A295]">
            {isAr
              ? `الحساب الحالي (${user.email}) لا يملك صلاحية الوصول إلى لوحة التحكم.`
              : `Current account (${user.email}) does not have admin permissions.`}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleSwitchAdminAccount}
              disabled={authBusy}
              className="px-5 py-2.5 rounded-xl bg-[#D4A853] text-[#0B0C10] text-xs font-bold cursor-pointer"
            >
              {isAr ? 'التبديل إلى حساب الإدارة' : 'Switch Admin Account'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-5 py-2.5 rounded-xl border border-[#262A36] text-[#F5F2EB] text-xs font-semibold cursor-pointer"
            >
              {isAr ? 'العودة للرئيسية' : 'Back Home'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeModule = navModules.find((m) => m.id === tab) || navModules[0];

  const renderAdminNav = (compact: boolean) => (
    <nav className="flex-1 overflow-y-auto p-3 space-y-1">
      {navModules.map((m) => {
        const Icon = m.icon;
        const active = tab === m.id;
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              setTab(m.id);
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              active
                ? 'bg-[#1B1912] text-[#D4A853] border border-[#D4A853]/35 font-bold'
                : 'text-[#A9A295] hover:text-[#F5F2EB] hover:bg-[#151822] border border-transparent'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon className="w-4 h-4 shrink-0" />
              {!compact && <span className="truncate">{isAr ? m.labelAr : m.labelEn}</span>}
            </span>
            {!compact && m.badge !== undefined && (
              <span className="font-mono text-[11px] tabular-nums text-[#8E93A2]">{m.badge}</span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#08090C] text-[#F5F2EB] flex">
      {/* Admin Internal Sidebar (Desktop) */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-e border-[#1E212B] bg-[#0D1016] transition-[width] ${
          sidebarCollapsed ? 'w-16' : 'w-60'
        }`}
      >
        <div className="h-14 px-3.5 border-b border-[#1E212B] flex items-center justify-between gap-2">
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2 min-w-0">
              <BrandLogo size={24} />
              <span className="text-xs font-bold text-[#F5F2EB] truncate">
                {isAr ? 'إدارة شيلتي' : 'SHEELATI Admin'}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label="Toggle sidebar"
            className="p-1.5 rounded-lg text-[#9B968C] hover:text-[#F5F2EB] cursor-pointer"
          >
            {sidebarCollapsed ? (
              <PanelRightOpen className="w-4 h-4" />
            ) : (
              <PanelRightClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {renderAdminNav(sidebarCollapsed)}

        <div className="p-3 border-t border-[#1E212B] space-y-1.5">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-[#9B968C] hover:text-[#F5F2EB] hover:bg-[#151822] cursor-pointer whitespace-nowrap"
          >
            <Home className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>{isAr ? 'العودة للموقع' : 'Back to Site'}</span>}
          </button>
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/');
            }}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-[#9B968C] hover:text-red-400 hover:bg-[#151822] cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>{isAr ? 'تسجيل الخروج' : 'Sign Out'}</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer for Admin */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[82vw] bg-[#0D1016] border-e border-[#1E212B] flex flex-col">
            <div className="h-14 px-4 border-b border-[#1E212B] flex items-center justify-between">
              <span className="text-sm font-bold text-[#F5F2EB]">
                {isAr ? 'لوحة التحكم' : 'Admin Console'}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-[#A9A295]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderAdminNav(false)}
          </div>
        </div>
      )}

      {/* Main Dashboard Viewport */}
      <div className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Top Header / Breadcrumbs */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E212B] pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 rounded-lg border border-[#262A36] text-[#F5F2EB]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2 text-xs text-[#8E93A2]">
                <span>{isAr ? 'لوحة التحكم' : 'Admin Console'}</span>
                <span aria-hidden="true">/</span>
                <span className="text-[#D4A853]">
                  {activeModule ? (isAr ? activeModule.labelAr : activeModule.labelEn) : ''}
                </span>
              </div>
              <h1 className="font-display text-2xl font-bold text-[#F5F2EB] mt-0.5">
                {activeModule ? (isAr ? activeModule.labelAr : activeModule.labelEn) : 'لوحة التحكم'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={loadDashboardData}
              disabled={loading}
              className="px-3.5 py-2 rounded-lg border border-[#262A36] bg-[#12141B] hover:border-[#D4A853]/50 text-xs font-medium text-[#F5F2EB] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#D4A853] ${loading ? 'animate-spin' : ''}`} />
              <span>{isAr ? 'تحديث' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/studios/shayla')}
              className="px-3.5 py-2 rounded-lg bg-[#D4A853] hover:bg-[#E2BA66] text-[#0B0C10] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Mic2 className="w-3.5 h-3.5" />
              <span>{isAr ? 'فتح الاستوديوهات' : 'Open Studios'}</span>
            </button>
          </div>
        </div>

        {/* =============================================================== */}
        {/* TAB 1: OVERVIEW (3 VOCAL STUDIOS + ENGINE STATUS)               */}
        {/* =============================================================== */}
        {tab === 'overview' && (
          <div className="space-y-6">
            {/* 4 Core KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  labelAr: 'مهام الاستوديوهات الثلاثة',
                  labelEn: '3-Studio Production Jobs',
                  value: String(studioStats.total),
                  subAr: `شيلات ${studioStats.shaylaCount} · أغاني ${studioStats.songCount} · زفات ${studioStats.zaffaCount}`,
                  gold: true,
                },
                {
                  labelAr: 'المستخدمون المسجّلون',
                  labelEn: 'Registered Users',
                  value: data ? String(data.users.length) : '—',
                  subAr: 'حسابات Firebase Auth',
                },
                {
                  labelAr: 'الأصوات الغنائية المرخّصة',
                  labelEn: 'Licensed Singing Voices',
                  value: String(catalogVoices.length || 12),
                  subAr: 'أصوات أصلية (رجالي ونسائي)',
                },
                {
                  labelAr: 'فريق المدراء',
                  labelEn: 'Admin Team',
                  value: `${adminsCount} / ${MAX_INVITED_ADMINS}`,
                  subAr: `${remainingAdminSlots} مقاعد متاحة`,
                  gold: true,
                },
              ].map((kpi) => (
                <div
                  key={kpi.labelEn}
                  className="rounded-xl border border-[#222634] bg-[#10131B] p-4 space-y-1.5"
                >
                  <p className="text-xs text-[#9B968C]">{isAr ? kpi.labelAr : kpi.labelEn}</p>
                  <p
                    className={`font-mono text-2xl font-bold tabular-nums ${
                      kpi.gold ? 'text-[#D4A853]' : 'text-[#F5F2EB]'
                    }`}
                  >
                    {kpi.value}
                  </p>
                  <p className="text-[11px] text-[#8E93A2]">{kpi.subAr}</p>
                </div>
              ))}
            </div>

            {/* 3 Independent Studios Control Strip */}
            <div className="rounded-xl border border-[#222634] bg-[#10131B] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#F5F2EB]">
                  {isAr ? 'الاستوديوهات الثلاثة المعتمدة (مسار ١٢ خطوة)' : 'Active 12-Step Studios'}
                </h2>
                <span className="text-xs text-[#8E93A2] font-mono tabular-nums">
                  Est. ${studioStats.totalEstimatedUsd.toFixed(2)} · Actual ${studioStats.totalActualUsd.toFixed(2)}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    route: '/studios/shayla',
                    icon: Mic2,
                    nameAr: 'استوديو الشيلات السعودية والخليجية',
                    subAr: '٩ تخصصات · مسار ١٢ خطوة',
                    count: studioStats.shaylaCount,
                  },
                  {
                    route: '/studios/songs',
                    icon: Music,
                    nameAr: 'استوديو الأغاني العربية والخليجية',
                    subAr: '٨ تخصصات · أصوات رجالية ونسائية',
                    count: studioStats.songCount,
                  },
                  {
                    route: '/studios/zaffa',
                    icon: Heart,
                    nameAr: 'استوديو الزفات والأفراح',
                    subAr: '٨ تخصصات · تخصيص أسماء العروسين',
                    count: studioStats.zaffaCount,
                  },
                ].map((st) => {
                  const Icon = st.icon;
                  return (
                    <div
                      key={st.route}
                      className="rounded-xl border border-[#1E2230] bg-[#0B0D13] p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Icon className="w-4 h-4 text-[#D4A853]" />
                          <span className="font-mono text-xs tabular-nums text-[#D4A853]">
                            {st.count} مهمة
                          </span>
                        </div>
                        <p className="text-sm font-bold text-[#F5F2EB]">{st.nameAr}</p>
                        <p className="text-xs text-[#8E93A2]">{st.subAr}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate(st.route)}
                        className="w-full py-2 rounded-lg border border-[#282D3B] bg-[#141822] hover:border-[#D4A853] text-xs font-semibold text-[#F5F2EB] cursor-pointer transition-colors"
                      >
                        {isAr ? 'فتح الاستوديو' : 'Open Studio'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Engine Readiness Summary */}
            <div className="rounded-xl border border-[#222634] bg-[#10131B] p-5 space-y-4">
              <h2 className="text-sm font-bold text-[#F5F2EB]">
                {isAr ? 'حالة محركات الغناء والذكاء الاصطناعي' : 'Vocal & AI Engine Status'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3.5 rounded-lg bg-[#0B0D13] border border-[#1E2230]">
                  <p className="text-[#8E93A2]">محرك الغناء الحقيقي</p>
                  <p className={`font-bold mt-1 ${trueSingingReady ? 'text-emerald-400' : 'text-[#D4A853]'}`}>
                    {trueSingingReady ? 'مفعّل للتوليد الحي' : 'بوابة الدفع مغلقة بأمان'}
                  </p>
                  <p className="font-mono text-[11px] text-[#8E93A2] mt-1">Google Lyria 4 (Primary)</p>
                </div>

                <div className="p-3.5 rounded-lg bg-[#0B0D13] border border-[#1E2230]">
                  <p className="text-[#8E93A2]">محرر الكلمات والتشكيل</p>
                  <p className="text-[#F5F2EB] font-bold mt-1">
                    {systemStatus?.gemini.configured ? 'متصل ونشط' : 'غير مهيأ'}
                  </p>
                  <p className="font-mono text-[11px] text-[#8E93A2] mt-1">
                    {systemStatus?.gemini.model || 'gemini-helium'}
                  </p>
                </div>

                <div className="p-3.5 rounded-lg bg-[#0B0D13] border border-[#1E2230]">
                  <p className="text-[#8E93A2]">معاينة الخطوة ١٢</p>
                  <p className="text-emerald-400 font-bold mt-1">نشطة (صفر تكلفة)</p>
                  <p className="font-mono text-[11px] text-[#8E93A2] mt-1">WAV 44.1kHz Stereo</p>
                </div>

                <div className="p-3.5 rounded-lg bg-[#0B0D13] border border-[#1E2230]">
                  <p className="text-[#8E93A2]">وضع الصيانة</p>
                  <p
                    className={`font-bold mt-1 ${
                      platformSettings.maintenanceMode ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                  >
                    {platformSettings.maintenanceMode ? 'مفعّل' : 'يعمل بشكل طبيعي'}
                  </p>
                  <p className="text-[11px] text-[#8E93A2] mt-1">
                    {platformSettings.maintenanceMode ? 'تظهر رسالة صيانة' : 'متاح للجميع'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB 2: 3-STUDIO PRODUCTION JOBS LOG                             */}
        {/* =============================================================== */}
        {tab === 'production_jobs' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#10131B] border border-[#222634]">
                {[
                  { id: 'all' as const, label: 'الكل' },
                  { id: 'shayla' as const, label: 'الشيلات' },
                  { id: 'song' as const, label: 'الأغاني' },
                  { id: 'zaffa' as const, label: 'الزفات' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setJobStudioFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      jobStudioFilter === f.id
                        ? 'bg-[#D4A853] text-[#0B0C10]'
                        : 'text-[#9B968C] hover:text-[#F5F2EB]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-[#8E93A2] absolute top-2.5 start-3" />
                <input
                  type="text"
                  value={jobSearch}
                  onChange={(e) => setJobSearch(e.target.value)}
                  placeholder="ابحث بالعنوان أو المزود أو الحالة..."
                  className="w-full ps-9 pe-3 py-2 rounded-lg bg-[#10131B] border border-[#222634] text-xs text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#222634] bg-[#10131B] overflow-hidden">
              {filteredJobs.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <p className="text-sm text-[#9B968C]">لا توجد مهام إنتاج مسجّلة تطابق الفلتر الحالي.</p>
                  <button
                    type="button"
                    onClick={() => navigate('/studios/shayla')}
                    className="px-4 py-2 rounded-lg bg-[#D4A853] text-[#0B0C10] text-xs font-bold cursor-pointer"
                  >
                    ابدأ أول مشروع في الاستوديو
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-start">
                    <thead>
                      <tr className="border-b border-[#1E2230] text-[#8E93A2] bg-[#0C0F16]">
                        <th className="py-3 px-4 font-semibold text-start">العنوان</th>
                        <th className="py-3 px-3 font-semibold text-start">الاستوديو</th>
                        <th className="py-3 px-3 font-semibold text-start">المزود</th>
                        <th className="py-3 px-3 font-semibold text-start">التصنيف الصوتي</th>
                        <th className="py-3 px-3 font-semibold text-start">الحالة</th>
                        <th className="py-3 px-3 font-semibold text-end">التكلفة</th>
                        <th className="py-3 px-4 font-semibold text-end">إجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#181C27]">
                      {filteredJobs.map((j) => (
                        <tr key={j.jobId} className="hover:bg-[#141824]">
                          <td className="py-3 px-4">
                            <p className="font-bold text-[#F5F2EB]">{j.title}</p>
                            <p className="text-[11px] text-[#8E93A2]">
                              {j.subGenre} · {j.maqam} · {j.bpm} BPM
                            </p>
                          </td>
                          <td className="py-3 px-3 text-[#CFCBC2]">
                            {j.studioType === 'zaffa'
                              ? 'الزفات'
                              : j.studioType === 'song'
                              ? 'الأغاني'
                              : 'الشيلات'}
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px] text-[#CFCBC2]">
                            {j.providerId}
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px] text-[#D4A853]">
                            {j.actualClassification}
                          </td>
                          <td className="py-3 px-3 text-[#CFCBC2]">{j.status}</td>
                          <td className="py-3 px-3 font-mono tabular-nums text-end text-[#F5F2EB]">
                            ${j.actualCostUsd.toFixed(2)} / est ${j.estimatedCostUsd.toFixed(2)}
                          </td>
                          <td className="py-3 px-4 text-end">
                            {j.status !== 'cancelled' && j.status !== 'completed' ? (
                              <button
                                type="button"
                                onClick={() => handleCancelJob(j.jobId)}
                                className="text-red-400 hover:underline cursor-pointer"
                              >
                                إلغاء
                              </button>
                            ) : (
                              <span className="text-[#7C808E]">—</span>
                            )}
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

        {/* =============================================================== */}
        {/* TAB 3: ORIGINAL LICENSED SINGING VOICE LIBRARY                  */}
        {/* =============================================================== */}
        {tab === 'voices' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#222634] bg-[#10131B] p-4 text-xs text-[#B8B0A0] flex flex-wrap items-center justify-between gap-2">
              <span>
                جميع الأصوات في المكتبة أصلية ومرخّصة بالكامل، ويمنع النظام تقليد أصوات فنانين حقيقيين دون تفويض موثق.
              </span>
              <span className="font-mono tabular-nums text-[#D4A853]">
                {catalogVoices.length} صوتاً معتمداً
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {catalogVoices.map((v) => (
                <div
                  key={v.voiceId}
                  className="rounded-xl border border-[#222634] bg-[#10131B] p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#F5F2EB]">{v.displayNameAr}</p>
                      <p className="text-[11px] text-[#8E93A2] font-mono">{v.voiceId}</p>
                    </div>
                    <span className="text-[11px] font-semibold text-[#D4A853]">
                      {v.gender === 'female' ? 'نسائي' : v.gender === 'group' ? 'جماعي' : 'رجالي'}
                    </span>
                  </div>
                  <p className="text-xs text-[#CFCBC2]">{v.performanceStyleAr}</p>
                  <div className="text-[11px] text-[#8E93A2] pt-2 border-t border-[#1C202C] space-y-1">
                    <p>اللهجة: {v.dialectSpecialtyAr}</p>
                    <p>
                      الاستوديوهات: {v.supportedStudios.join(' · ')}
                    </p>
                    <p className="text-emerald-400/90">
                      {v.identityPreservationSupported
                        ? 'يدعم الحفاظ على هوية الصوت عبر Lyria 4'
                        : 'صوت مرخّص أصلي'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB 4: FULL SONG PROVIDERS & PLATFORM MAINTENANCE               */}
        {/* =============================================================== */}
        {tab === 'providers' && (
          <div className="space-y-6">
            <AdminMusicEnginePanel
              adminEmail={user.email || ''}
              adminUid={user.uid}
              isAr={isAr}
              showToast={showToast}
            />

            <div className="rounded-xl border border-[#222634] bg-[#10131B] p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-[#F5F2EB]">
                <Settings className="w-4 h-4 text-[#D4A853]" />
                <span>إعدادات الصيانة وحدود التشغيل</span>
              </div>

              <label className="flex items-center justify-between gap-4 rounded-lg bg-[#0B0D13] border border-[#1E2230] p-4 cursor-pointer">
                <div>
                  <p className="text-xs font-bold text-[#F5F2EB]">تفعيل وضع الصيانة</p>
                  <p className="text-[11px] text-[#8E93A2] mt-0.5">
                    يُظهر إشعار صيانة للمستخدمين مع إبقاء لوحة الإدارة متاحة للمدراء.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={platformDraft.maintenanceMode}
                  onChange={(e) =>
                    setPlatformDraft((p) => ({ ...p, maintenanceMode: e.target.checked }))
                  }
                  className="w-5 h-5 accent-[#D4A853]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1.5 text-xs text-[#A9A295]">
                  <span>الحد الأقصى لطول الكلمات (حرف)</span>
                  <input
                    type="number"
                    min={500}
                    max={12000}
                    value={platformDraft.maxLyricsChars}
                    onChange={(e) =>
                      setPlatformDraft((p) => ({
                        ...p,
                        maxLyricsChars: Number(e.target.value) || 4000,
                      }))
                    }
                    className="w-full rounded-lg bg-[#0B0D13] border border-[#222634] px-3.5 py-2 font-mono tabular-nums text-xs text-[#F5F2EB]"
                  />
                </label>
                <label className="space-y-1.5 text-xs text-[#A9A295]">
                  <span>الحد اليومي لمهام التوليد لكل مستخدم</span>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={platformDraft.maxDailyGenerationsPerUser}
                    onChange={(e) =>
                      setPlatformDraft((p) => ({
                        ...p,
                        maxDailyGenerationsPerUser: Number(e.target.value) || 20,
                      }))
                    }
                    className="w-full rounded-lg bg-[#0B0D13] border border-[#222634] px-3.5 py-2 font-mono tabular-nums text-xs text-[#F5F2EB]"
                  />
                </label>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={handleSavePlatform}
                className="px-5 py-2.5 rounded-xl bg-[#D4A853] hover:bg-[#E2BA66] text-[#0B0C10] text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'جارٍ الحفظ...' : 'حفظ الإعدادات'}</span>
              </button>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB 5: USERS MANAGEMENT                                         */}
        {/* =============================================================== */}
        {tab === 'users' && (
          <div className="space-y-4">
            <div className="relative max-w-sm">
              <Search className="w-4 h-4 text-[#8E93A2] absolute top-2.5 start-3" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="ابحث بالاسم أو البريد أو الدور..."
                className="w-full ps-9 pe-3 py-2 rounded-lg bg-[#10131B] border border-[#222634] text-xs text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
              />
            </div>

            <div className="rounded-xl border border-[#222634] bg-[#10131B] overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead>
                  <tr className="border-b border-[#1E2230] text-[#8E93A2] bg-[#0C0F16]">
                    <th className="py-3 px-4 font-semibold text-start">المستخدم</th>
                    <th className="py-3 px-3 font-semibold text-start">الدور</th>
                    <th className="py-3 px-4 font-semibold text-start">اللهجة المفضلة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#181C27]">
                  {filteredUsers.map((u) => (
                    <tr key={u.uid} className="hover:bg-[#141824]">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#F5F2EB]">{u.displayName || 'مستخدم'}</p>
                        <p className="text-[11px] text-[#8E93A2] font-mono">{u.email}</p>
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={u.role || 'user'}
                          onChange={(e) =>
                            handleUpdateUser(u, { role: e.target.value as UserRole })
                          }
                          className="rounded-lg bg-[#0B0D13] border border-[#242836] px-2.5 py-1 text-xs text-[#F5F2EB]"
                        >
                          <option value="user">user</option>
                          <option value="support">support</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-[#CFCBC2]">
                        {u.dialectPref || 'najdi'}
                      </td>
                    </tr>
                  ))}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-[#8E93A2]">
                        لا يوجد مستخدمون مطابقون للبحث.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB 6: ADMIN TEAM MANAGEMENT (MAX 10 INVITED GMAIL ADMINS)      */}
        {/* =============================================================== */}
        {tab === 'admins' && (
          <div className="space-y-6">
            <div className="rounded-xl border border-[#222634] bg-[#10131B] p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Shield className="w-5 h-5 text-[#D4A853]" />
                <div>
                  <p className="text-sm font-bold text-[#F5F2EB]">المدير الرئيسي للنظام (Super Admin)</p>
                  <p className="text-xs font-mono text-[#8E93A2]">{BOOTSTRAPPED_ADMIN_EMAIL}</p>
                </div>
              </div>
              <span className="text-xs font-mono tabular-nums text-[#D4A853]">
                المدراء الإضافيون: {adminsCount} / {MAX_INVITED_ADMINS}
              </span>
            </div>

            {isSuperAdmin && (
              <form
                onSubmit={handleInviteAdmin}
                className="rounded-xl border border-[#222634] bg-[#10131B] p-5 space-y-4"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-[#F5F2EB]">
                  <UserPlus className="w-4 h-4 text-[#D4A853]" />
                  <span>إضافة مدير جديد بحساب Gmail</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    type="email"
                    required
                    dir="ltr"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="admin@gmail.com"
                    className="rounded-lg bg-[#0B0D13] border border-[#242836] px-3.5 py-2 text-xs text-[#F5F2EB]"
                  />
                  <input
                    type="text"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="اسم المدير (اختياري)"
                    className="rounded-lg bg-[#0B0D13] border border-[#242836] px-3.5 py-2 text-xs text-[#F5F2EB]"
                  />
                  <select
                    value={inviteRole}
                    onChange={(e) => {
                      const next = e.target.value as 'admin' | 'support' | 'finance';
                      setInviteRole(next);
                      setInvitePerms(ROLE_PRESET_PERMISSIONS[next]);
                    }}
                    className="rounded-lg bg-[#0B0D13] border border-[#242836] px-3.5 py-2 text-xs text-[#F5F2EB]"
                  >
                    <option value="admin">مدير عام (Admin)</option>
                    <option value="support">دعم ومراقبة (Support)</option>
                    <option value="finance">مراقبة المزودين (Finance/Ops)</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {PERMISSION_META.map((pm) => (
                    <label
                      key={pm.key}
                      className="flex items-center gap-2 rounded-lg bg-[#0B0D13] border border-[#1E2230] px-3 py-2 text-xs text-[#CFCBC2] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(invitePerms[pm.key])}
                        onChange={(e) =>
                          setInvitePerms((prev) => ({ ...prev, [pm.key]: e.target.checked }))
                        }
                        className="accent-[#D4A853]"
                      />
                      <span>{isAr ? pm.labelAr : pm.labelEn}</span>
                    </label>
                  ))}
                </div>

                {inviteError && <p className="text-xs text-red-400">{inviteError}</p>}

                <button
                  type="submit"
                  disabled={saving || remainingAdminSlots === 0}
                  className="px-5 py-2.5 rounded-xl bg-[#D4A853] hover:bg-[#E2BA66] text-[#0B0C10] text-xs font-bold cursor-pointer disabled:opacity-40"
                >
                  {saving ? 'جارٍ الإضافة...' : 'اعتماد إضافة المدير'}
                </button>
              </form>
            )}

            <div className="rounded-xl border border-[#222634] bg-[#10131B] overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead>
                  <tr className="border-b border-[#1E2230] text-[#8E93A2] bg-[#0C0F16]">
                    <th className="py-3 px-4 font-semibold text-start">المدير</th>
                    <th className="py-3 px-3 font-semibold text-start">الدور</th>
                    <th className="py-3 px-3 font-semibold text-start">الحالة</th>
                    {isSuperAdmin && <th className="py-3 px-4 font-semibold text-end">إدارة</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#181C27]">
                  {(data?.admins || []).map((adm) => (
                    <tr key={adm.email} className="hover:bg-[#141824]">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#F5F2EB]">{adm.displayName}</p>
                        <p className="text-[11px] font-mono text-[#8E93A2]">{adm.email}</p>
                      </td>
                      <td className="py-3 px-3 text-[#CFCBC2]">{adm.role}</td>
                      <td className="py-3 px-3">
                        <span className={adm.active ? 'text-emerald-400' : 'text-red-400'}>
                          {adm.active ? 'مفعّل' : 'موقوف'}
                        </span>
                      </td>
                      {isSuperAdmin && (
                        <td className="py-3 px-4 text-end space-x-3 space-x-reverse">
                          <button
                            type="button"
                            onClick={() => handleToggleAdminEnabled(adm)}
                            className="text-[#D4A853] hover:underline cursor-pointer"
                          >
                            {adm.active ? 'إيقاف' : 'تفعيل'}
                          </button>
                          {confirmRemoveEmail === adm.id ? (
                            <button
                              type="button"
                              onClick={() => handleRemoveAdmin(adm.id)}
                              className="text-red-400 font-bold hover:underline cursor-pointer"
                            >
                              تأكيد الحذف
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveEmail(adm.id)}
                              className="text-red-400/80 hover:text-red-400 cursor-pointer inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                  {(!data || data.admins.length === 0) && (
                    <tr>
                      <td colSpan={isSuperAdmin ? 4 : 3} className="py-8 text-center text-[#8E93A2]">
                        لا يوجد مدراء إضافيون حالياً.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

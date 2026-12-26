import React, { useState } from 'react';
import {
  Compass,
  Globe,
  Heart,
  LogIn,
  LogOut,
  Menu,
  Mic2,
  Music,
  Plus,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useApp } from '../context/AppContext';

interface SunoSidebarProps {
  currentPath: string;
  navigate: (to: string) => void;
}

export const SunoSidebar: React.FC<SunoSidebarProps> = ({ currentPath, navigate }) => {
  const { user, profile, isAdmin, lang, toggleLang, logout } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isAr = lang === 'ar';

  const navItems = [
    { path: '/', labelAr: 'الرئيسية', labelEn: 'Home', icon: Compass },
    { path: '/producer', labelAr: 'المنتج الذكي (Lyria)', labelEn: 'Intelligent Producer', icon: Sparkles },
    { path: '/studios/shayla', labelAr: 'استوديو الشيلات', labelEn: 'Shaylat Studio', icon: Mic2 },
    { path: '/studios/songs', labelAr: 'استوديو الأغاني', labelEn: 'Songs Studio', icon: Music },
    { path: '/studios/zaffa', labelAr: 'استوديو الزفات', labelEn: 'Zaffat Studio', icon: Heart },
  ];

  const handleNav = (to: string) => {
    navigate(to);
    setMobileOpen(false);
  };

  const isActive = (itemPath: string) =>
    itemPath === '/' ? currentPath === '/' || currentPath === '' : currentPath.startsWith(itemPath);

  const renderSidebarBody = () => (
    <div className="flex flex-col h-full bg-[#0E1015] text-[#F5F2EB] select-none">
      {/* Brand Wordmark */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-[#1E212B] shrink-0">
        <button
          type="button"
          onClick={() => handleNav('/')}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A853] rounded"
        >
          <BrandLogo size={30} />
          <span className="font-display text-xl font-extrabold tracking-tight text-[#F5F2EB]">
            {isAr ? 'شيلتي' : 'SHEELATI'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-2 rounded-lg text-[#A9A295] hover:text-[#F5F2EB] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary Studio Action CTA */}
      <div className="px-4 pt-4 pb-2 shrink-0">
        <button
          type="button"
          onClick={() => handleNav('/producer')}
          className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#E2B45A] to-[#D4973E] hover:from-[#ECC574] hover:to-[#E0A750] text-[#0B0C10] font-bold text-sm flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer shadow-lg shadow-[#D4A853]/15"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>{isAr ? 'بدء إنتاج ذكي' : 'New AI Production'}</span>
        </button>
      </div>

      {/* Primary Vertical Navigation (Home + Intelligent Producer + 3 12-Step Studios + Admin) */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1" aria-label="Primary Sidebar Navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.path);
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => handleNav(item.path)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#1A1D27] text-[#F5F2EB] font-semibold'
                  : 'text-[#9B968C] hover:text-[#F5F2EB] hover:bg-[#141720]'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#D4A853]' : 'text-[#7C808E]'}`} />
              <span className="truncate">{isAr ? item.labelAr : item.labelEn}</span>
            </button>
          );
        })}

        {isAdmin && (
          <div className="pt-3 mt-3 border-t border-[#1E212B]">
            <button
              type="button"
              onClick={() => handleNav('/admin')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                isActive('/admin')
                  ? 'bg-[#1D1B14] text-[#D4A853] font-semibold border border-[#D4A853]/30'
                  : 'text-[#D4A853]/90 hover:text-[#D4A853] hover:bg-[#161820]'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span className="truncate">{isAr ? 'لوحة التحكم' : 'Admin Console'}</span>
            </button>
          </div>
        )}
      </nav>

      {/* Bottom Account & Language */}
      <div className="p-3.5 border-t border-[#1E212B] space-y-2.5 shrink-0">
        {user ? (
          <div className="flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              onClick={() => handleNav('/profile')}
              className="flex items-center gap-2.5 min-w-0 flex-1 py-1.5 px-2 rounded-lg hover:bg-[#141720] transition-colors cursor-pointer text-start"
            >
              <div className="w-8 h-8 rounded-full bg-[#1C202B] border border-[#2B3040] flex items-center justify-center text-xs font-bold text-[#D4A853] shrink-0">
                {(profile?.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F5F2EB] truncate">
                  {profile?.displayName || user.email?.split('@')[0]}
                </p>
                <p className="text-[11px] text-[#7C808E] truncate">{user.email}</p>
              </div>
            </button>

            <button
              type="button"
              onClick={async () => {
                await logout();
                handleNav('/');
              }}
              title={isAr ? 'تسجيل الخروج' : 'Sign Out'}
              className="p-2 rounded-lg text-[#7C808E] hover:text-red-400 hover:bg-[#141720] transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleNav('/auth')}
            className="w-full py-2.5 px-4 rounded-xl border border-[#2A2E3C] bg-[#141720] hover:border-[#D4A853]/60 text-sm font-semibold text-[#F5F2EB] flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogIn className="w-4 h-4 text-[#D4A853]" />
            <span>{isAr ? 'تسجيل الدخول' : 'Sign In'}</span>
          </button>
        )}

        <div className="flex items-center justify-between pt-1 px-1 text-[11px] text-[#7C808E]">
          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex items-center gap-1.5 hover:text-[#F5F2EB] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{isAr ? 'English' : 'العربية'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleNav('/legal')}
            className="hover:text-[#F5F2EB] transition-colors cursor-pointer whitespace-nowrap"
          >
            {isAr ? 'الشروط والترخيص' : 'Terms'}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar Rail (240px) */}
      <aside
        className={`hidden lg:block fixed top-0 bottom-0 z-30 w-60 border-[#1E212B] ${
          isAr ? 'right-0 border-l' : 'left-0 border-r'
        }`}
      >
        {renderSidebarBody()}
      </aside>

      {/* Compact Mobile Top Header (56px — strictly under 15% mobile sticky cap) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-[#0E1015]/95 backdrop-blur-md border-b border-[#1E212B] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            className="p-2 -ms-1 rounded-lg text-[#F5F2EB] hover:bg-[#171A23] cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => handleNav('/')}
            className="flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BrandLogo size={26} />
            <span className="font-display text-lg font-extrabold text-[#F5F2EB]">
              {isAr ? 'شيلتي' : 'SHEELATI'}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {user ? (
            <button
              type="button"
              onClick={() => handleNav('/profile')}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161922] border border-[#242836] text-xs font-medium text-[#F5F2EB] cursor-pointer whitespace-nowrap"
            >
              <UserIcon className="w-3.5 h-3.5 text-[#D4A853]" />
              <span className="truncate max-w-[96px]">
                {profile?.displayName || user.email?.split('@')[0]}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('/auth')}
              className="px-3.5 py-1.5 rounded-lg bg-[#D4A853] text-[#0B0C10] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {isAr ? 'دخول' : 'Sign In'}
            </button>
          )}
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div
            className={`relative z-10 w-72 max-w-[85vw] h-full border-[#1E212B] shadow-2xl ${
              isAr ? 'ms-auto border-r' : 'me-auto border-l'
            }`}
          >
            {renderSidebarBody()}
          </div>
        </div>
      )}
    </>
  );
};

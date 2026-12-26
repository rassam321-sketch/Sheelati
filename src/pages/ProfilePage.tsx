import React, { useEffect, useState } from 'react';
import { Bell, Save, Trash2, User as UserIcon } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  deleteUserOwnedData,
  fetchUserNotifications,
  updateUserProfile,
} from '../services/firestoreService';
import { NotificationItem } from '../types/sheelati';

interface ProfilePageProps {
  navigate: (to: string) => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({ navigate }) => {
  const { user, profile, refreshProfile, logout, showToast } = useApp();
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [dialectPref, setDialectPref] = useState(profile?.dialectPref || 'najdi');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setPhone(profile.phone || '');
      setDialectPref(profile.dialectPref || 'najdi');
    }
  }, [profile]);

  useEffect(() => {
    if (!user) return;
    fetchUserNotifications(user.uid)
      .then(setNotifications)
      .catch(() => {});
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#F5F2EB]">الملف الشخصي</h1>
        <p className="text-sm text-[#A9A295]">سجّل الدخول لإدارة بيانات حسابك وأرصدتك.</p>
        <button
          type="button"
          onClick={() => navigate('/auth')}
          className="px-6 py-2.5 rounded-lg bg-[#D4A853] text-[#0B0C10] font-bold text-sm cursor-pointer"
        >
          تسجيل الدخول
        </button>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateUserProfile(user.uid, { displayName, phone, dialectPref });
      await refreshProfile();
      showToast('تم تحديث بيانات ملفك الشخصي بنجاح', 'success');
    } catch {
      showToast('تعذر حفظ التغييرات. تأكد من تفعيل البريد الإلكتروني.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccountData = async () => {
    try {
      await deleteUserOwnedData(user.uid);
      await logout();
      showToast('تم حذف بيانات حسابك ومشاريعك من قاعدة البيانات.', 'info');
      navigate('/');
    } catch {
      showToast('تعذر حذف البيانات حالياً.', 'error');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="border-b border-[#262A36] pb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#D4A853] font-medium">إعدادات الحساب والخصوصية</p>
          <h1 className="font-display text-3xl font-bold text-[#F5F2EB] mt-1">الملف الشخصي</h1>
        </div>
        <button
          type="button"
          onClick={() => navigate('/studios/shayla')}
          className="px-4 py-2 rounded-lg bg-[#D4A853] hover:bg-[#E5C17A] text-[#0B0C10] text-xs font-bold cursor-pointer whitespace-nowrap"
        >
          الانتقال إلى الاستوديو
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <form onSubmit={handleSave} className="lg:col-span-7 rounded-xl border border-[#262A36] bg-[#12141B] p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-[#F5F2EB] flex items-center gap-2">
            <UserIcon className="w-4 h-4 text-[#D4A853]" />
            <span>البيانات الأساسية</span>
          </h2>

          <div>
            <label className="block text-xs text-[#A9A295] mb-1.5">الاسم المعروض</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0C10] border border-[#262A36] text-sm text-[#F5F2EB]"
            />
          </div>

          <div>
            <label className="block text-xs text-[#A9A295] mb-1.5">البريد الإلكتروني</label>
            <input
              type="email"
              disabled
              dir="ltr"
              value={user.email || ''}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0C10]/60 border border-[#262A36] text-sm text-[#A9A295]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#A9A295] mb-1.5">رقم الجوال (اختياري)</label>
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+966 5X XXX XXXX"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0C10] border border-[#262A36] text-sm text-[#F5F2EB]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#A9A295] mb-1.5">اللهجة المفضلة</label>
              <select
                value={dialectPref}
                onChange={(e) => setDialectPref(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0C10] border border-[#262A36] text-sm text-[#F5F2EB]"
              >
                <option value="najdi">نجدي سعودي</option>
                <option value="hijazi">حجازي</option>
                <option value="janoubi">جنوبي</option>
                <option value="khaleeji">خليجي عام</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#D4A853] hover:bg-[#E5C17A] text-[#0B0C10] font-bold text-sm cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'جاري الحفظ...' : 'حفظ التغييرات'}</span>
          </button>
        </form>

        <div className="lg:col-span-5 space-y-6">
          {/* Notifications */}
          <div className="rounded-xl border border-[#262A36] bg-[#12141B] p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-[#F5F2EB] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#D4A853]" />
              <span>الإشعارات ({notifications.length})</span>
            </h2>
            <div className="space-y-2.5 max-h-56 overflow-y-auto">
              {notifications.map((n) => (
                <div key={n.id} className="p-3 rounded-lg bg-[#0B0C10] border border-[#262A36]">
                  <p className="text-xs font-semibold text-[#F5F2EB]">{n.title}</p>
                  <p className="text-[11px] text-[#A9A295] mt-1">{n.body}</p>
                </div>
              ))}
              {notifications.length === 0 && (
                <p className="text-xs text-[#A9A295]">لا توجد إشعارات جديدة.</p>
              )}
            </div>
          </div>

          {/* Account & Data Deletion (Legal Compliance) */}
          <div className="rounded-xl border border-red-500/30 bg-[#12141B] p-6 space-y-3">
            <h3 className="font-display text-sm font-bold text-red-300 flex items-center gap-2">
              <Trash2 className="w-4 h-4" />
              <span>حذف البيانات والحساب</span>
            </h3>
            <p className="text-xs text-[#A9A295] leading-relaxed">
              وفقاً لسياسة الخصوصية، يمكنك طلب حذف مشاريعك وقصائدك وملفك الشخصي نهائياً من قاعدة البيانات في أي وقت.
            </p>
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="px-4 py-2 rounded-lg border border-red-500/40 text-xs text-red-300 hover:bg-red-500/10 cursor-pointer"
              >
                حذف بياناتي نهائياً
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDeleteAccountData}
                  className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                >
                  تأكيد الحذف النهائي
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-4 py-2 rounded-lg border border-[#262A36] text-xs text-[#A9A295] cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

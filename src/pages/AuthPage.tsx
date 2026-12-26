import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { Mail, Lock, User as UserIcon, KeyRound, CheckCircle2, AlertCircle } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { BrandLogo } from '../components/BrandLogo';

interface AuthPageProps {
  navigate: (to: string) => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({ navigate }) => {
  const { user, lang, showToast } = useApp();
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast(lang === 'ar' ? 'تم تسجيل الدخول عبر Google بنجاح' : 'Signed in with Google', 'success');
      navigate('/studios/shayla');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setErrorMsg('تم إغلاق نافذة تسجيل الدخول قبل الإكمال.');
      } else {
        setErrorMsg('تعذر تسجيل الدخول عبر Google حالياً. يرجى المحاولة مجدداً.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!email.trim() || !email.includes('@')) {
      setErrorMsg('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, email.trim());
        setInfoMsg('تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.');
      } else if (mode === 'register') {
        if (password.length < 6) {
          setErrorMsg('يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.');
          setLoading(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: displayName.trim() });
        }
        await sendEmailVerification(cred.user);
        setInfoMsg(
          'تم إنشاء الحساب وإرسال رابط التفعيل لبريدك الإلكتروني. يرجى تأكيد البريد لتفعيل الحفظ السحابي الكامل، أو استخدم تسجيل الدخول عبر Google للبدء الفوري.'
        );
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        showToast('أهلاً بك مجدداً في شيلتي AI', 'success');
        navigate('/studios/shayla');
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'تسجيل البريد وكلمة المرور غير مفعل حالياً في إعدادات Firebase Console لهذا المشروع. يمكنك تسجيل الدخول فوراً عبر Google، أو تفعيل مزود Email/Password من Firebase Console > Authentication > Sign-in method.'
        );
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setErrorMsg('البريد الإلكتروني أو كلمة المرور غير صحيحة.');
      } else if (code === 'auth/email-already-in-use') {
        setErrorMsg('هذا البريد الإلكتروني مسجل مسبقاً. يرجى تسجيل الدخول بدلاً من ذلك.');
      } else {
        setErrorMsg('حدث خطأ أثناء المصادقة. تأكد من صحة البيانات وحاول مجدداً.');
      }
    } finally {
      setLoading(false);
    }
  };

  if (user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20">
        <div className="rounded-xl border border-[#262A36] bg-[#12141B] p-8 space-y-5 text-center">
          <CheckCircle2 className="w-10 h-10 text-[#D4A853] mx-auto" />
          <h2 className="font-display text-2xl font-bold text-[#F5F2EB]">
            {lang === 'ar' ? 'أنت مسجل الدخول بالفعل' : 'You are already signed in'}
          </h2>
          <p className="text-sm text-[#A9A295]">{user.email}</p>
          {!user.emailVerified && (
            <div className="p-4 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs text-amber-200 space-y-2">
              <p>بريدك الإلكتروني غير مؤكد بعد. يرجى التحقق من صندوق الوارد وتأكيد الحساب لتفعيل جميع عمليات الحفظ.</p>
              <button
                type="button"
                onClick={async () => {
                  await sendEmailVerification(user);
                  showToast('تمت إعادة إرسال رابط التفعيل لبريدك.', 'success');
                }}
                className="underline font-semibold cursor-pointer"
              >
                إعادة إرسال رابط التفعيل
              </button>
            </div>
          )}
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/studios/shayla')}
              className="px-6 py-2.5 rounded-lg bg-[#D4A853] text-[#0B0C10] font-semibold text-sm cursor-pointer"
            >
              دخول استوديو الشيلات
            </button>
            <button
              type="button"
              onClick={() => navigate('/studios/zaffa')}
              className="px-6 py-2.5 rounded-lg border border-[#262A36] text-[#F5F2EB] text-sm cursor-pointer"
            >
              استوديو الزفات
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="rounded-xl border border-[#262A36] bg-[#12141B] p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <BrandLogo size={40} />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#F5F2EB]">
            {mode === 'login'
              ? lang === 'ar' ? 'تسجيل الدخول إلى شيلتي' : 'Sign in to Sheelati AI'
              : mode === 'register'
              ? lang === 'ar' ? 'إنشاء حساب جديد' : 'Create an Account'
              : lang === 'ar' ? 'استعادة كلمة المرور' : 'Reset Password'}
          </h1>
          <p className="text-xs text-[#A9A295]">
            {lang === 'ar'
              ? 'احفظ قصائدك، قارن معايناتك الثلاث، وأدر مكتبتك الصوتية بأمان.'
              : 'Save lyrics, compare your three previews, and manage purchased masters securely.'}
          </p>
        </div>

        {/* Google One-Click Auth (Primary Enabled Provider) */}
        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={loading}
          className="w-full py-3 px-4 rounded-lg bg-[#F5F2EB] hover:bg-white text-[#0B0C10] font-semibold text-sm flex items-center justify-center gap-3 transition-colors disabled:opacity-50 cursor-pointer"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
            <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z" />
            <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z" />
            <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
          </svg>
          <span>{lang === 'ar' ? 'المتابعة السريعة عبر Google' : 'Continue with Google'}</span>
        </button>

        <div className="flex items-center gap-3 text-xs text-[#A9A295]">
          <span className="flex-1 h-px bg-[#262A36]" />
          <span>{lang === 'ar' ? 'أو بالبريد الإلكتروني' : 'or with email'}</span>
          <span className="flex-1 h-px bg-[#262A36]" />
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs text-[#A9A295] mb-1.5">
                {lang === 'ar' ? 'الاسم الكامل' : 'Full Name'}
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-[#A9A295] absolute top-3.5 start-3.5" />
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: فهد العتيبي' : 'e.g. Fahad Al-Otaibi'}
                  className="w-full ps-10 pe-3.5 py-2.5 rounded-lg bg-[#0B0C10] border border-[#262A36] focus:border-[#D4A853] focus:outline-none text-sm text-[#F5F2EB]"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs text-[#A9A295] mb-1.5">
              {lang === 'ar' ? 'البريد الإلكتروني' : 'Email Address'}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#A9A295] absolute top-3.5 start-3.5" />
              <input
                type="email"
                required
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full ps-10 pe-3.5 py-2.5 rounded-lg bg-[#0B0C10] border border-[#262A36] focus:border-[#D4A853] focus:outline-none text-sm text-[#F5F2EB]"
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div>
              <label className="block text-xs text-[#A9A295] mb-1.5">
                {lang === 'ar' ? 'كلمة المرور' : 'Password'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#A9A295] absolute top-3.5 start-3.5" />
                <input
                  type="password"
                  required
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full ps-10 pe-3.5 py-2.5 rounded-lg bg-[#0B0C10] border border-[#262A36] focus:border-[#D4A853] focus:outline-none text-sm text-[#F5F2EB]"
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-lg border border-red-500/40 bg-red-500/10 text-xs text-red-200 flex items-start gap-2.5 leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="p-3.5 rounded-lg border border-[#D4A853]/40 bg-[#D4A853]/10 text-xs text-[#F5F2EB] flex items-start gap-2.5 leading-relaxed">
              <KeyRound className="w-4 h-4 shrink-0 mt-0.5 text-[#D4A853]" />
              <span>{infoMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-lg bg-[#D4A853] hover:bg-[#E5C17A] text-[#0B0C10] font-bold text-sm transition-colors disabled:opacity-50 cursor-pointer"
          >
            {loading
              ? 'جاري المعالجة...'
              : mode === 'login'
              ? lang === 'ar' ? 'تسجيل الدخول' : 'Sign In'
              : mode === 'register'
              ? lang === 'ar' ? 'إنشاء الحساب' : 'Create Account'
              : lang === 'ar' ? 'إرسال رابط الاستعادة' : 'Send Reset Link'}
          </button>
        </form>

        <div className="pt-3 border-t border-[#262A36] flex items-center justify-between text-xs text-[#A9A295]">
          {mode !== 'register' ? (
            <button type="button" onClick={() => setMode('register')} className="hover:text-[#D4A853] cursor-pointer">
              {lang === 'ar' ? 'حساب جديد؟ سجّل الآن' : 'Need an account? Sign up'}
            </button>
          ) : (
            <button type="button" onClick={() => setMode('login')} className="hover:text-[#D4A853] cursor-pointer">
              {lang === 'ar' ? 'لديك حساب؟ سجّل الدخول' : 'Already have an account?'}
            </button>
          )}
          {mode !== 'reset' && (
            <button type="button" onClick={() => setMode('reset')} className="hover:text-[#D4A853] cursor-pointer">
              {lang === 'ar' ? 'نسيت كلمة المرور؟' : 'Forgot password?'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { ShieldCheck } from 'lucide-react';

export const LegalPage: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
      <div className="border-b border-[#262A36] pb-6 space-y-2">
        <div className="flex items-center gap-2 text-[#D4A853] text-xs font-medium">
          <ShieldCheck className="w-4 h-4" />
          <span>الامتثال القانوني وحقوق الملكية الفكرية</span>
        </div>
        <h1 className="font-display text-3xl font-bold text-[#F5F2EB]">
          الشروط والأحكام، سياسة الخصوصية، وتراخيص الشيلات
        </h1>
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold text-[#D4A853]">1. ملكية القصائد والكلمات المدخلة</h2>
        <p className="text-sm text-[#A9A295] leading-relaxed">
          يحتفظ المستخدم بكامل حقوق الملكية الفكرية لقصائده وكلماته الأصلية. يُشترط قبل أي عملية توليد إقرار المستخدم بأنه يملك حقوق النص المدخل أو حاصل على إذن صريح من الشاعر. لا تستخدم منصة شيلتي AI قصائد المستخدمين الخاصة لإعادة نشرها أو بيعها للغير.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold text-[#D4A853]">2. حماية حقوق الأصوات ومنع الانتحال</h2>
        <p className="text-sm text-[#A9A295] leading-relaxed">
          تلتزم شيلتي AI بأعلى معايير الأخلاقيات الصوتية؛ جميع البصمات الصوتية المتاحة داخل الاستوديو هي نماذج صوتية تركيبية أصلية مرخصة، ولا تتيح المنصة تقليد أو استنساخ صوت أي منشد أو شخصية عامة دون تفويض خطي موثق وقابل للتحقق.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold text-[#D4A853]">3. نطاق الترخيص الشخصي مقابل التجاري</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="p-5 rounded-xl border border-[#262A36] bg-[#12141B] space-y-2">
            <h3 className="font-display text-base font-bold text-[#F5F2EB]">الترخيص الشخصي والمناسبات</h3>
            <p className="text-xs text-[#A9A295] leading-relaxed">
              يشمل الاستخدام في الزواجات، الزفات، التخرج، الإهداءات العائلية، والمشاركة غير الربحية على حسابات التواصل الشخصي.
            </p>
          </div>
          <div className="p-5 rounded-xl border border-[#262A36] bg-[#12141B] space-y-2">
            <h3 className="font-display text-base font-bold text-[#F5F2EB]">الترخيص التجاري والإعلامي</h3>
            <p className="text-xs text-[#A9A295] leading-relaxed">
              يمنح حقوق البث الإعلاني، القنوات التجارية، الفعاليات المؤسسية، والتوزيع الرقمي التجاري الكامل مع فاتورة ضريبية معتمدة بالريال السعودي.
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold text-[#D4A853]">4. الخصوصية وحذف البيانات</h2>
        <p className="text-sm text-[#A9A295] leading-relaxed">
          تُحفظ مشاريعك وقصائدك وملفاتك في قاعدة بيانات Cloud Firestore مع عزل كامل يضمن عدم وصول أي مستخدم آخر لبياناتك. كما نوفر من صفحة «الملف الشخصي» خيار حذف حسابك وبياناتك نهائياً في أي وقت.
        </p>
      </section>
    </div>
  );
};

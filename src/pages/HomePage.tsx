import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Heart,
  Mic2,
  Music,
  Play,
  ShieldCheck,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { ASSETS } from '../data/catalog';
import { useApp } from '../context/AppContext';

interface HomePageProps {
  navigate: (to: string) => void;
}

const PRODUCTION_STAGES = [
  {
    num: '01',
    stepsAr: 'الخطوات ١ – ٣',
    stepsEn: 'Steps 1–3',
    titleAr: 'تحديد نوع العمل والكلمات واللهجة',
    titleEn: 'Work Type, Lyrics & Dialect',
    descAr:
      'اختر التخصص الدقيق داخل الاستوديو، اكتب كلماتك يدوياً أو بمساعدة المحرر المدمج مع تقسيم المقاطع وضبط التشكيل دون تعديل نصك تلقائياً.',
    descEn:
      'Pick your exact sub-genre, write or assist lyrics with section tags and Tashkeel while keeping your original words intact.',
  },
  {
    num: '02',
    stepsAr: 'الخطوات ٤ – ٧',
    stepsEn: 'Steps 4–7',
    titleAr: 'الصوت الغنائي والمقام والإيقاع',
    titleEn: 'Singing Voice, Maqam & Tempo',
    descAr:
      'اختر صوت المغني من مكتبة الأصوات الأصلية المرخّصة، ثم اضبط الهوية الإقليمية والمقام العربي وسرعة BPM ومدة العمل وصيغة الإخراج.',
    descEn:
      'Choose a licensed original singing voice, then dial in regional style, Arabic Maqam, BPM, duration, and output format.',
  },
  {
    num: '03',
    stepsAr: 'الخطوات ٨ – ١٠',
    stepsEn: 'Steps 8–10',
    titleAr: 'توليد ومقارنة ٣ تصورات مختلفة فعلياً',
    titleEn: 'Generate & Compare 3 Distinct Concepts',
    descAr:
      'راجع التكلفة التقديرية قبل التنفيذ، وقارن بين ٣ تصورات غنائية متمايزة (A / B / C) تختلف في اللحن والأداء الصوتي والتوزيع الموسيقي.',
    descEn:
      'Review estimated cost upfront, then audition and compare 3 genuinely distinct vocal concepts (A / B / C).',
  },
  {
    num: '04',
    stepsAr: 'الخطوات ١١ – ١٢',
    stepsEn: 'Steps 11–12',
    titleAr: 'التحرير الاستوديوي والمعاينة الفعلية والتصدير',
    titleEn: 'Studio Editing, Live Clip Preview & Export',
    descAr:
      'أعد توليد مقطع محدد أو مدّد العمل أو افصل المسارات (Stems)، واستمع لمعاينة صوتية فعلية للمقدمة والكوبليه واللازمة قبل الاعتماد والتصدير.',
    descEn:
      'Inpaint sections, extend tracks, split stems, and audition a real playable clip of Intro, Verse, Chorus, or Outro before final export.',
  },
];

export const HomePage: React.FC<HomePageProps> = ({ navigate }) => {
  const { lang } = useApp();
  const isAr = lang === 'ar';
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <div className="w-full pb-20">
      {/* ================================================================= */}
      {/* 1. FOCUSED EDITORIAL HERO                                         */}
      {/* ================================================================= */}
      <section className="relative border-b border-[#1E212B] overflow-hidden">
        <div className="absolute inset-0">
          {!heroImgFailed ? (
            <img
              src={ASSETS.heroStudio}
              alt={isAr ? 'استوديو شيلتي للإنتاج الغنائي' : 'SHEELATI vocal production studio'}
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover object-center opacity-35"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#19150E] via-[#0B0C10] to-[#08090C]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-[#08090C]/75 via-[#08090C]/80 to-[#08090C]" />
        </div>

        <div className="relative max-w-5xl mx-auto px-4 sm:px-8 pt-14 pb-16 lg:pt-20 lg:pb-20 space-y-6">
          <p className="text-xs sm:text-sm font-medium text-[#D4A853]">
            {isAr
              ? 'استوديو الإنتاج الغنائي العربي والخليجي بالذكاء الاصطناعي · مسار ١٢ خطوة'
              : 'AI Arabic & Gulf Full Song Generation Studio · 12-Step Pipeline'}
          </p>

          <h1
            className="font-display font-extrabold text-[#F5F2EB] leading-[1.15] tracking-tight max-w-3xl"
            style={{ fontSize: 'clamp(2.25rem, 4.2vw, 3.6rem)', textWrap: 'balance' }}
          >
            {isAr
              ? 'أنتج الشيلات والأغاني والزفات بغناء حقيقي كامل'
              : 'Produce Saudi Shaylat, Arabic Songs & Zaffat with Full Singing'}
          </h1>

          <p className="text-sm sm:text-base text-[#B6B0A4] max-w-2xl leading-relaxed">
            {isAr
              ? 'ثلاثة استوديوهات مستقلة ومتخصصة تقودك عبر ١٢ خطوة احترافية من كتابة الأبيات وضبط اللهجة واختيار الصوت الغنائي والمقام، حتى مقارنة ٣ تصورات مختلفة والمعاينة الصوتية الفعلية قبل التصدير.'
              : 'Three independent production studios guiding you through 12 structured steps—from Arabic lyrics and dialect to licensed singing voices, Maqam selection, 3 distinct concepts, and playable clip auditioning.'}
          </p>

          {/* Single Primary CTA (Intelligent Producer) + Quiet Secondary 12-Step Studio Links */}
          <div className="flex flex-wrap items-center gap-3.5 pt-2">
            <button
              type="button"
              onClick={() => navigate('/producer')}
              className="px-6 py-3 rounded-xl bg-[#D4A853] hover:bg-[#E2BA66] text-[#0B0C10] font-extrabold text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isAr ? 'ابدأ مع المنتج الذكي (Lyria)' : 'Open Intelligent Producer'}</span>
              <ArrowIcon className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => navigate('/studios/shayla')}
              className="px-4 py-3 rounded-xl border border-[#282D3B] bg-[#11141C] hover:border-[#D4A853]/50 text-sm font-semibold text-[#F5F2EB] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {isAr ? 'استوديو الشيلات (١٢ خطوة)' : 'Shaylat Studio'}
            </button>

            <button
              type="button"
              onClick={() => navigate('/studios/songs')}
              className="px-4 py-3 rounded-xl border border-[#282D3B] bg-[#11141C] hover:border-[#D4A853]/50 text-sm font-semibold text-[#F5F2EB] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {isAr ? 'استوديو الأغاني' : 'Songs Studio'}
            </button>

            <button
              type="button"
              onClick={() => navigate('/studios/zaffa')}
              className="px-4 py-3 rounded-xl border border-[#282D3B] bg-[#11141C] hover:border-[#D4A853]/50 text-sm font-semibold text-[#F5F2EB] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {isAr ? 'استوديو الزفات والأفراح' : 'Zaffat Studio'}
            </button>
          </div>

          {/* Unboxed Proof Metadata */}
          <div className="pt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#8E93A2]">
            <span>{isAr ? '٣ استوديوهات متخصصة' : '3 independent studios'}</span>
            <span aria-hidden="true">·</span>
            <span>{isAr ? '٢٥ نوعاً فنياً' : '25 specialized sub-genres'}</span>
            <span aria-hidden="true">·</span>
            <span>{isAr ? '١٢ صوتاً غنائياً مرخّصاً' : '12 licensed original voices'}</span>
            <span aria-hidden="true">·</span>
            <span>{isAr ? 'معاينة صوتية فعلية في الخطوة ١٢' : 'Playable clip auditioning in Step 12'}</span>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 2. THE 3 INDEPENDENT STUDIOS (ASYMMETRIC BENTO SHOWCASE)          */}
      {/* ================================================================= */}
      <section className="max-w-6xl mx-auto px-4 sm:px-8 pt-12 space-y-6">
        <div className="space-y-1">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F2EB]">
            {isAr ? 'الاستوديوهات الثلاثة المستقلة' : 'Three Dedicated Production Studios'}
          </h2>
          <p className="text-xs sm:text-sm text-[#9B968C]">
            {isAr
              ? 'اختر الاستوديو المناسب لعملك ليتم ضبط القوالب اللحنية والمقامات والإيقاعات والأصوات الغنائية المتاحة تلقائياً.'
              : 'Select the studio built for your project to load tailored sub-genres, vocal eligibility, Maqam scales, and tempos.'}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Primary Featured Card: Intelligent Music Producer (Google Lyria Methodology) */}
          <div className="lg:col-span-2 rounded-2xl border border-[#D4A853]/45 bg-gradient-to-br from-[#17140E] via-[#10131B] to-[#0E1118] p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="flex items-center gap-2.5 text-xs text-[#D4A853] font-bold">
                <Sparkles className="w-4 h-4" />
                <span>
                  {isAr
                    ? 'جديد · استوديو المنتج الموسيقي الذكي بمنهجية Google Lyria'
                    : 'New · Intelligent Music Production Studio (Google Lyria Methodology)'}
                </span>
              </div>
              <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#F5F2EB]">
                {isAr
                  ? 'تحدث مع موزّعك الموسيقي الذكي دون كتابة أي Prompt تقني'
                  : 'Converse with Your AI Music Producer — Zero Technical Prompting'}
              </h3>
              <p className="text-sm text-[#CFC8BA] leading-relaxed">
                {isAr
                  ? 'محادثة عربية تفاعلية ذكية تفهم نوع العمل والكلمات واللون السعودي والخليجي والإيقاع والصوت والتوزيع تلقائياً، ثم تبني Prompt احترافياً من ١٣ بنداً وتجهزه للتوليد الفعلي عبر Google Lyria مع مكتبة أعمال وذاكرة لذوقك وتعديلات ما بعد الإنتاج.'
                  : 'An adaptive Arabic producer conversation that understands your work type, lyrics, Gulf style, rhythm, voice, and arrangement—composing a 13-section Google Lyria prompt with saved taste memory and post-production revisions.'}
              </p>
              <p className="text-xs text-[#9B968C]">
                {isAr
                  ? 'محادثة ذكية خطوة بخطوة · حفظ الكلمات حرفياً · فحص التوافق الموسيقي · ١١ إجراء تعديل بعد الإنتاج'
                  : 'Adaptive dialogue · Verbatim Arabic lyrics · Musical compatibility guard · 11 post-production revisions'}
              </p>
            </div>
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => navigate('/producer')}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-[#E2B45A] to-[#D4973E] hover:from-[#ECC574] hover:to-[#E0A750] text-[#0B0C10] font-extrabold text-sm inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-all shadow-lg shadow-[#D4A853]/15"
              >
                <Sparkles className="w-4 h-4" />
                <span>{isAr ? 'دخول المنتج الذكي' : 'Launch Intelligent Producer'}</span>
                <ArrowIcon className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Featured Wide Card: Shaylat Studio */}
          <div className="lg:col-span-2 rounded-2xl border border-[#2A2F3D] bg-[#10131B] p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="flex items-center gap-2.5 text-xs text-[#D4A853] font-semibold">
                <Mic2 className="w-4 h-4" />
                <span>{isAr ? 'الاستوديو الأول · ٩ تخصصات سعودية وخليجية' : 'Studio 01 · 9 Saudi & Gulf Sub-Genres'}</span>
              </div>
              <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#F5F2EB]">
                {isAr ? 'استوديو الشيلات السعودية والخليجية' : 'Saudi & Gulf Shaylat Studio'}
              </h3>
              <p className="text-sm text-[#B6B0A4] leading-relaxed">
                {isAr
                  ? 'مسار إنتاج كامل من ١٢ خطوة يغطي الشيلات الحماسية والوطنية وشيلات المدح والفخر والمناسبات والرثاء والتراثية والحديثة والنجدية والحجازية والجنوبية والخليجية والإنشادية والإيقاعية.'
                  : 'Complete 12-step pipeline covering energetic, national, praise, occasions, elegy, traditional, modern, Najdi, Hijazi, Southern, Gulf, and chanted rhythmic Shaylat.'}
              </p>
              <p className="text-xs text-[#8E93A2] leading-relaxed">
                {isAr
                  ? 'حماسية · وطنية · مدح وفخر · مناسبات · رثاء · تراثية · حديثة · نجدية وحجازية وجنوبية · إنشادية وإيقاعية'
                  : 'Energetic · National · Praise · Occasions · Elegy · Heritage · Modern · Regional · Rhythmic Chant'}
              </p>
            </div>
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => navigate('/studios/shayla')}
                className="px-6 py-3 rounded-xl bg-[#D4A853] hover:bg-[#E2BA66] text-[#0B0C10] font-bold text-sm inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
              >
                <span>{isAr ? 'دخول استوديو الشيلات' : 'Open Shaylat Studio'}</span>
                <ArrowIcon className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Studio 2: Arabic & Gulf Songs */}
          <div className="rounded-2xl border border-[#222634] bg-[#10131B] p-6 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-[#D4A853] font-semibold">
                <Music className="w-4 h-4" />
                <span>{isAr ? 'الاستوديو الثاني · ٨ أنماط غنائية · رجالي ونسائي' : 'Studio 02 · 8 Genres · Male & Female Voices'}</span>
              </div>
              <h3 className="font-display text-xl font-bold text-[#F5F2EB]">
                {isAr ? 'استوديو الأغاني العربية والخليجية' : 'Arabic & Gulf Songs Studio'}
              </h3>
              <p className="text-sm text-[#B6B0A4] leading-relaxed">
                {isAr
                  ? 'إنتاج أغانٍ سعودية وخليجية وعربية حديثة ورومانسية وطربية وشعبية وتراثية وهادئة وحزينة وحماسية وسينمائية بتوزيع موسيقي كامل.'
                  : 'Produce Saudi, Khaleeji, modern Arabic, romantic, Tarab, folk, emotional, upbeat, and cinematic songs with full vocal performance.'}
              </p>
              <p className="text-xs text-[#8E93A2]">
                {isAr
                  ? 'سعودية وخليجية · عربية حديثة · رومانسية · طربية · شعبية · هادئة وحزينة · حماسية · سينمائية'
                  : 'Saudi & Khaleeji · Modern Arabic · Romantic · Tarab · Folk · Emotional · Upbeat · Cinematic'}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => navigate('/studios/songs')}
                className="px-5 py-2.5 rounded-xl border border-[#2C3242] bg-[#161A24] hover:border-[#D4A853] text-sm font-bold text-[#F5F2EB] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
              >
                <span>{isAr ? 'دخول استوديو الأغاني' : 'Open Songs Studio'}</span>
                <ArrowIcon className="w-4 h-4 text-[#D4A853]" />
              </button>
            </div>
          </div>

          {/* Studio 3: Zaffat & Weddings */}
          <div className="rounded-2xl border border-[#222634] bg-[#10131B] p-6 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-[#D4A853] font-semibold">
                <Heart className="w-4 h-4" />
                <span>{isAr ? 'الاستوديو الثالث · ٨ تخصصات · تخصيص الأسماء' : 'Studio 03 · 8 Wedding Types · Name Personalization'}</span>
              </div>
              <h3 className="font-display text-xl font-bold text-[#F5F2EB]">
                {isAr ? 'استوديو الزفات والأفراح' : 'Zaffat & Weddings Studio'}
              </h3>
              <p className="text-sm text-[#B6B0A4] leading-relaxed">
                {isAr
                  ? 'إنتاج زفات العرسان والزفات النسائية والرجالية وزفات الملكة والخطوبة ودخول العروس وزفات بأسماء العروسين والعائلات بالهوية الخليجية والسعودية.'
                  : 'Create royal groom, bridal entrance, ladies-only, men-only, engagement, family, and custom couple-name Gulf & Saudi Zaffat.'}
              </p>
              <p className="text-xs text-[#8E93A2]">
                {isAr
                  ? 'زفات عرسان · نسائية · رجالية · ملكة وخطوبة · دخول العروس · بأسماء العروسين · عائلية · تقليدية وحديثة'
                  : 'Groom · Bridal · Ladies · Men · Engagement · Custom Names · Family · Traditional & Modern'}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => navigate('/studios/zaffa')}
                className="px-5 py-2.5 rounded-xl border border-[#2C3242] bg-[#161A24] hover:border-[#D4A853] text-sm font-bold text-[#F5F2EB] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
              >
                <span>{isAr ? 'دخول استوديو الزفات' : 'Open Zaffat Studio'}</span>
                <ArrowIcon className="w-4 h-4 text-[#D4A853]" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 3. THE 12-STEP PRODUCTION JOURNEY                                 */}
      {/* ================================================================= */}
      <section className="max-w-6xl mx-auto px-4 sm:px-8 pt-14 space-y-6">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-bold text-[#F5F2EB]">
            {isAr ? 'رحلة الإنتاج الاحترافي في ١٢ خطوة' : 'The 12-Step Production Architecture'}
          </h2>
          <p className="text-xs sm:text-sm text-[#9B968C]">
            {isAr
              ? 'مسار موحّد في الاستوديوهات الثلاثة يضمن الحفاظ على كلماتك الحرفية وهوية الصوت المختار حتى التصدير.'
              : 'A consistent studio workflow across Shaylat, Songs, and Zaffat—preserving verbatim lyrics and vocal identity.'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {PRODUCTION_STAGES.map((stage) => (
            <div
              key={stage.num}
              className="rounded-xl border border-[#1E2230] bg-[#0F1219] p-5 space-y-2.5"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono font-bold tabular-nums text-[#D4A853]">{stage.num}</span>
                <span className="text-[#8E93A2]">{isAr ? stage.stepsAr : stage.stepsEn}</span>
              </div>
              <h3 className="text-sm font-bold text-[#F5F2EB]">
                {isAr ? stage.titleAr : stage.titleEn}
              </h3>
              <p className="text-xs text-[#9B968C] leading-relaxed">
                {isAr ? stage.descAr : stage.descEn}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ================================================================= */}
      {/* 4. REAL FULL SONG GENERATION ARCHITECTURE TRANSPARENCY            */}
      {/* ================================================================= */}
      <section className="max-w-6xl mx-auto px-4 sm:px-8 pt-14">
        <div className="rounded-2xl border border-[#1E2230] bg-[#0F1219] p-6 sm:p-7 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#D4A853]">
              <ShieldCheck className="w-4 h-4" />
              <span>{isAr ? 'غناء حقيقي — لا تعليق صوتي' : 'Genuine Singing, Never TTS'}</span>
            </div>
            <p className="text-xs text-[#A9A295] leading-relaxed">
              {isAr
                ? 'بنية مزودين موحّدة (Google Lyria 4 أساسياً وLyria 3.5 وElevenLabs احتياطياً) تفصل بصرامة بين الغناء الحقيقي الكامل وبين المعاينة الموسيقية.'
                : 'Unified Full Song Generation adapters (Google Lyria 4 primary, Lyria 3.5 & ElevenLabs fallbacks) strictly separated from spoken TTS.'}
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#D4A853]">
              <Sliders className="w-4 h-4" />
              <span>{isAr ? 'تحرير متعدد الجولات وحفظ الكلمات' : 'Multi-Turn Editing & Lyrics Lock'}</span>
            </div>
            <p className="text-xs text-[#A9A295] leading-relaxed">
              {isAr
                ? 'إعادة توليد مقطع محدد، تمديد العمل، استخراج نسخة بدون غناء، وفصل المسارات (Stems) مع الحفاظ الكامل على كلماتك الأصلية.'
                : 'Section inpainting, track extension, instrumental extraction, and stem separation while preserving your lyrics verbatim.'}
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#D4A853]">
              <Play className="w-4 h-4" />
              <span>{isAr ? 'معاينة صوتية فعلية في الخطوة ١٢' : 'Playable Step 12 Clip Audition'}</span>
            </div>
            <p className="text-xs text-[#A9A295] leading-relaxed">
              {isAr
                ? 'استمع مباشرة لمقطع من المقدمة أو الكوبليه أو اللازمة أو الخاتمة بموجة صوتية حقيقية قبل اعتماد النسخة النهائية وتصديرها.'
                : 'Audition Intro, Verse, Chorus, or Outro clips with a real interactive waveform before approving final export.'}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};

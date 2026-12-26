import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  FileText,
  Loader2,
  PenTool,
  Send,
  SkipForward,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  ChatMessageClient,
  ProducerSpecClient,
  ProducerStage,
  QuickChoiceChipClient,
} from './producerTypes';

interface ProducerChatPanelProps {
  messages: ChatMessageClient[];
  currentStage: ProducerStage;
  spec: ProducerSpecClient;
  busy: boolean;
  onSendMessage: (text: string, directPatch?: Partial<ProducerSpecClient>) => Promise<void>;
  onUploadLyricsFile: (file: File) => Promise<void>;
  onComposeAiLyrics: (brief: {
    topic: string;
    occasion: string;
    dialect: string;
    rhyme: string;
    emotion: string;
    customNames: string;
  }) => Promise<void>;
  onEnhanceLyrics: (rawLyrics: string, instructions: string) => Promise<void>;
  onApproveLyrics: (lyricsText: string) => Promise<void>;
}

const STARTER_EXAMPLES = [
  'أبي عرضة جنوبية حماسية للمدح بصوت رجالي جماعي وطبول تقليدية فقط',
  'أبي زفة أفراح فخمة بلهجة حجازية وإيقاع مهيب ودفوف فقط بدون موسيقى',
  'أبي شيلة نجدية حماسية بصوت رجالي جهوري مع ردّات جماعية',
  'أبي أغنية خليجية رومانسية هادئة بصوت دافئ وتوزيع حديث',
];

export const ProducerChatPanel: React.FC<ProducerChatPanelProps> = ({
  messages,
  currentStage,
  spec,
  busy,
  onSendMessage,
  onUploadLyricsFile,
  onComposeAiLyrics,
  onEnhanceLyrics,
  onApproveLyrics,
}) => {
  const [input, setInput] = useState('');
  const [lyricsToolOpen, setLyricsToolOpen] = useState<'none' | 'paste' | 'ai_write' | 'enhance'>('none');
  const [lyricsDraftText, setLyricsDraftText] = useState(spec.approvedLyrics || spec.rawLyrics || '');
  const [enhanceInstructions, setEnhanceInstructions] = useState('');
  const [briefTopic, setBriefTopic] = useState('');
  const [briefOccasion, setBriefOccasion] = useState('');
  const [briefDialect, setBriefDialect] = useState(spec.dialect || 'نجدية سعودية');
  const [briefRhyme, setBriefRhyme] = useState('');
  const [briefEmotion, setBriefEmotion] = useState('حماسي وفخر');
  const [briefNames, setBriefNames] = useState('');

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, busy, lyricsToolOpen]);

  useEffect(() => {
    if (spec.rawLyrics && !lyricsDraftText) {
      setLyricsDraftText(spec.rawLyrics);
    }
  }, [spec.rawLyrics]);

  useEffect(() => {
    if (currentStage === 'lyrics' && spec.lyricsStatus === 'draft_awaiting_approval') {
      setLyricsDraftText(spec.rawLyrics || '');
    }
  }, [currentStage, spec.lyricsStatus, spec.rawLyrics]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || busy) return;
    setInput('');
    await onSendMessage(trimmed);
  };

  const handleChipClick = async (chip: QuickChoiceChipClient) => {
    if (busy) return;
    if (chip.id === 'lm_ready') {
      setLyricsToolOpen('paste');
      return;
    }
    if (chip.id === 'lm_ai') {
      setLyricsToolOpen('ai_write');
      return;
    }
    if (chip.id === 'lm_enh') {
      setLyricsToolOpen('enhance');
      return;
    }
    if (chip.id === 'lyr_approve' && (spec.rawLyrics || lyricsDraftText)) {
      await onApproveLyrics(lyricsDraftText || spec.rawLyrics);
      setLyricsToolOpen('none');
      return;
    }
    if (chip.id === 'lyr_enhance' && (spec.rawLyrics || lyricsDraftText)) {
      await onEnhanceLyrics(lyricsDraftText || spec.rawLyrics, 'تحسين الوزن والقافية وتنسيق المقاطع');
      return;
    }
    await onSendMessage(chip.value);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await onUploadLyricsFile(file);
    setLyricsToolOpen('paste');
  };

  const latestMessage = messages[messages.length - 1];
  const latestChips = latestMessage?.role === 'producer' ? latestMessage.chips || [] : [];

  return (
    <div className="flex flex-col h-full min-h-[560px] lg:h-[calc(100vh-11rem)] rounded-2xl border border-[#1E2230] bg-[#0D1017] overflow-hidden">
      {/* Subtle Producer Header */}
      <div className="px-5 py-3.5 border-b border-[#1A1E2B] bg-[#10131C] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#D4A853]/15 border border-[#D4A853]/35 flex items-center justify-center text-[#D4A853] shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#F5F2EB] truncate">المنتج الموسيقي الذكي</p>
            <p className="text-[11px] text-[#8E93A2] truncate">
              صف ما تتخيله بالعربية وسأتولى إعداد مواصفات الإنتاج الكاملة لـ Google Lyria
            </p>
          </div>
        </div>

        {currentStage === 'extra_details' && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              onSendMessage('تجاوز التفاصيل الإضافية وانتقل لمراجعة الطلب', {
                skippedStages: [...spec.skippedStages, 'extra_details'],
              })
            }
            className="px-3 py-1.5 rounded-lg border border-[#2B3040] bg-[#161A24] hover:border-[#D4A853]/60 text-xs font-semibold text-[#D4A853] inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <SkipForward className="w-3.5 h-3.5" />
            <span>تجاوز للمراجعة</span>
          </button>
        )}
      </div>

      {/* Conversation Stream */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-5 space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-start' : 'items-end'}`}
          >
            <div
              className={`max-w-[92%] sm:max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                msg.role === 'user'
                  ? 'bg-[#D4A853] text-[#0B0C10] font-medium rounded-tr-sm'
                  : 'bg-[#141824] border border-[#222736] text-[#F5F2EB] rounded-tl-sm'
              }`}
            >
              {msg.text}
            </div>

            {msg.role === 'producer' && msg.inferredFields && msg.inferredFields.length > 0 && (
              <p className="mt-1.5 text-[11px] text-[#9B968C] px-1">
                تم فهمه تلقائياً: {msg.inferredFields.join(' · ')}
              </p>
            )}
          </div>
        ))}

        {/* Quick Starter Prompts (shown only on initial greeting) */}
        {messages.length <= 1 && (
          <div className="pt-2 space-y-2">
            <p className="text-xs font-medium text-[#8E93A2]">أمثلة سريعة يمكنك البدء بها مباشرة:</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {STARTER_EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  disabled={busy}
                  onClick={() => onSendMessage(ex)}
                  className="text-start p-3 rounded-xl border border-[#222634] bg-[#111520] hover:border-[#D4A853]/60 hover:bg-[#151A28] text-xs text-[#D6D1C6] leading-relaxed transition-colors cursor-pointer"
                >
                  «{ex}»
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Contextual Chips for the Current Single Question */}
        {latestChips.length > 0 && !busy && (
          <div className="pt-1 space-y-2">
            <div className="flex flex-wrap gap-2">
              {latestChips.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => handleChipClick(chip)}
                  title={chip.hintAr}
                  className="px-3.5 py-2 rounded-xl border border-[#2A3040] bg-[#131722] hover:border-[#D4A853] hover:text-[#F5F2EB] text-xs font-semibold text-[#E2DDD2] transition-colors cursor-pointer"
                >
                  {chip.labelAr}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Interactive Lyrics Approval Card when draft is ready */}
        {spec.lyricsStatus === 'draft_awaiting_approval' && (
          <div className="rounded-xl border border-[#D4A853]/40 bg-[#15130E] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#D4A853]">
                <FileText className="w-4 h-4" />
                <span>مراجعة واعتماد الكلمات قبل المتابعة</span>
              </div>
              <span className="text-[11px] text-[#A9A295]">يمكنك التعديل مباشرة قبل الاعتماد</span>
            </div>
            <textarea
              value={lyricsDraftText}
              onChange={(e) => setLyricsDraftText(e.target.value)}
              rows={6}
              dir="rtl"
              className="w-full rounded-xl border border-[#2A2F3D] bg-[#0B0D13] p-3 text-sm text-[#F5F2EB] leading-relaxed focus:outline-none focus:border-[#D4A853]"
              placeholder="اكتب أو عدّل أبياتك هنا..."
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy || !lyricsDraftText.trim()}
                onClick={async () => {
                  await onApproveLyrics(lyricsDraftText.trim());
                  setLyricsToolOpen('none');
                }}
                className="px-4 py-2 rounded-xl bg-[#D4A853] hover:bg-[#E2BA66] text-[#0B0C10] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>اعتماد هذه الكلمات</span>
              </button>
              <button
                type="button"
                disabled={busy || !lyricsDraftText.trim()}
                onClick={() => onEnhanceLyrics(lyricsDraftText.trim(), 'تحسين السلاسة والإيقاع للغناء')}
                className="px-3.5 py-2 rounded-xl border border-[#2D3343] bg-[#161A24] hover:border-[#D4A853]/60 text-xs font-semibold text-[#F5F2EB] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Wand2 className="w-3.5 h-3.5 text-[#D4A853]" />
                <span>تحسين الوزن والسلاسة</span>
              </button>
            </div>
          </div>
        )}

        {/* Dedicated Lyrics Workspace Panel (Paste / Upload / AI Write / Enhance) */}
        {lyricsToolOpen !== 'none' && (
          <div className="rounded-xl border border-[#282D3C] bg-[#121622] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#D4A853]">
                {lyricsToolOpen === 'ai_write' ? (
                  <>
                    <PenTool className="w-4 h-4" />
                    <span>تأليف الكلمات بالذكاء الاصطناعي</span>
                  </>
                ) : lyricsToolOpen === 'enhance' ? (
                  <>
                    <Wand2 className="w-4 h-4" />
                    <span>تحسين كلماتك الحالية للغناء</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-4 h-4" />
                    <span>إدخال أو رفع كلماتك الجاهزة</span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLyricsToolOpen('none')}
                className="text-xs text-[#8E93A2] hover:text-[#F5F2EB] cursor-pointer"
              >
                إغلاق
              </button>
            </div>

            {lyricsToolOpen === 'ai_write' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={briefTopic}
                    onChange={(e) => setBriefTopic(e.target.value)}
                    placeholder="الموضوع أو الفكرة (مثلاً: مدح وفخر بأهل الجنوب)"
                    className="rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-xs text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
                  />
                  <input
                    type="text"
                    value={briefOccasion}
                    onChange={(e) => setBriefOccasion(e.target.value)}
                    placeholder="المناسبة (زواج، حفل، وطني، مناسبة خاصة)"
                    className="rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-xs text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
                  />
                  <input
                    type="text"
                    value={briefDialect}
                    onChange={(e) => setBriefDialect(e.target.value)}
                    placeholder="اللهجة (نجدية، جنوبية، حجازية، خليجية)"
                    className="rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-xs text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
                  />
                  <input
                    type="text"
                    value={briefEmotion}
                    onChange={(e) => setBriefEmotion(e.target.value)}
                    placeholder="المشاعر المطلوبة (حماس، فخر، فرح، رومانسية)"
                    className="rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-xs text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
                  />
                  <input
                    type="text"
                    value={briefRhyme}
                    onChange={(e) => setBriefRhyme(e.target.value)}
                    placeholder="القافية المفضلة (اختياري)"
                    className="rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-xs text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
                  />
                  <input
                    type="text"
                    value={briefNames}
                    onChange={(e) => setBriefNames(e.target.value)}
                    placeholder="أسماء تُذكر في الأبيات (اختياري)"
                    className="rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-xs text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy || (!briefTopic.trim() && !briefOccasion.trim())}
                  onClick={async () => {
                    await onComposeAiLyrics({
                      topic: briefTopic.trim() || briefOccasion.trim(),
                      occasion: briefOccasion.trim(),
                      dialect: briefDialect.trim(),
                      rhyme: briefRhyme.trim(),
                      emotion: briefEmotion.trim(),
                      customNames: briefNames.trim(),
                    });
                    setLyricsToolOpen('none');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#D4A853] hover:bg-[#E2BA66] text-[#0B0C10] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>اكتب الكلمات واعرضها للاعتماد</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#9B968C]">
                    ألصق قصيدتك هنا أو ارفع ملف TXT / DOCX مباشرة:
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg border border-[#2C3142] bg-[#161A25] hover:border-[#D4A853]/60 text-[11px] font-semibold text-[#F5F2EB] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#D4A853]" />
                    <span>رفع ملف TXT / Word</span>
                  </button>
                </div>
                <textarea
                  value={lyricsDraftText}
                  onChange={(e) => setLyricsDraftText(e.target.value)}
                  rows={5}
                  dir="rtl"
                  placeholder="ألصق أبيات الشيلة أو الأغنية أو الزفة هنا..."
                  className="w-full rounded-xl border border-[#262B3A] bg-[#0B0D13] p-3 text-sm text-[#F5F2EB] leading-relaxed focus:outline-none focus:border-[#D4A853]"
                />
                {lyricsToolOpen === 'enhance' && (
                  <input
                    type="text"
                    value={enhanceInstructions}
                    onChange={(e) => setEnhanceInstructions(e.target.value)}
                    placeholder="ملاحظات التحسين (اختياري: مثلاً اجعل اللازمة أقوى مع الحفاظ على الأسماء)"
                    className="w-full rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-xs text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
                  />
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {lyricsToolOpen === 'enhance' ? (
                    <button
                      type="button"
                      disabled={busy || !lyricsDraftText.trim()}
                      onClick={async () => {
                        await onEnhanceLyrics(lyricsDraftText.trim(), enhanceInstructions.trim());
                        setLyricsToolOpen('none');
                      }}
                      className="px-4 py-2 rounded-xl bg-[#D4A853] hover:bg-[#E2BA66] text-[#0B0C10] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>حسّن الكلمات واعرضها للاعتماد</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy || !lyricsDraftText.trim()}
                      onClick={async () => {
                        await onApproveLyrics(lyricsDraftText.trim());
                        setLyricsToolOpen('none');
                      }}
                      className="px-4 py-2 rounded-xl bg-[#D4A853] hover:bg-[#E2BA66] text-[#0B0C10] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>حفظ واعتماد الكلمات</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {busy && (
          <div className="flex items-center justify-end gap-2 text-xs text-[#D4A853] px-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>المنتج الموسيقي يحلّل طلبك...</span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Hidden File Input for TXT/DOCX */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.docx"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Chat Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-3.5 border-t border-[#1A1E2B] bg-[#10131C] flex items-end gap-2 shrink-0"
      >
        <button
          type="button"
          onClick={() => setLyricsToolOpen(lyricsToolOpen === 'none' ? 'paste' : 'none')}
          title="إدخال أو تأليف أو رفع الكلمات"
          className="p-2.5 rounded-xl border border-[#262B3A] bg-[#151926] hover:border-[#D4A853]/60 text-[#A9A295] hover:text-[#D4A853] transition-colors cursor-pointer shrink-0"
        >
          <FileText className="w-4 h-4" />
        </button>

        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSubmit(e);
            }
          }}
          rows={1}
          disabled={busy}
          dir="rtl"
          placeholder="اكتب وصف العمل الذي تريده، أو أجب عن سؤال المنتج..."
          className="flex-1 resize-none rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3.5 py-2.5 text-sm text-[#F5F2EB] placeholder-[#6E7382] focus:outline-none focus:border-[#D4A853] max-h-32"
        />

        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="px-4 py-2.5 rounded-xl bg-[#D4A853] hover:bg-[#E2BA66] text-[#0B0C10] font-bold text-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 shrink-0 transition-colors"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">إرسال</span>
        </button>
      </form>
    </div>
  );
};

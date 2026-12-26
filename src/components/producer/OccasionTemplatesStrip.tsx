import React from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { LYRIA_OCCASION_TEMPLATES, LyriaOccasionTemplate } from '../../lib/lyriaOccasionTemplates';

interface OccasionTemplatesStripProps {
  selectedTemplateId: string | null;
  collapsed: boolean;
  disabled?: boolean;
  onToggleCollapse: () => void;
  onApplyTemplate: (template: LyriaOccasionTemplate) => void;
}

export const OccasionTemplatesStrip: React.FC<OccasionTemplatesStripProps> = ({
  selectedTemplateId,
  collapsed,
  disabled,
  onToggleCollapse,
  onApplyTemplate,
}) => {
  const activeTemplate = LYRIA_OCCASION_TEMPLATES.find((t) => t.id === selectedTemplateId);

  return (
    <section
      aria-label="قوالب المناسبات الجاهزة"
      className="rounded-2xl border border-[#1E2230] bg-[#0E1119] overflow-hidden"
    >
      <button
        type="button"
        onClick={onToggleCollapse}
        className="w-full min-h-[48px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-start hover:bg-[#131724] transition-colors cursor-pointer"
      >
        <div className="min-w-0">
          <div className="text-xs sm:text-sm font-extrabold text-[#F5F2EB] truncate">
            قوالب المناسبات السعودية والخليجية الجاهزة (إعدادات Google Lyria 4)
          </div>
          <div className="text-[11px] text-[#9B968C] truncate mt-0.5">
            {activeTemplate
              ? `القالب النشط: ${activeTemplate.titleAr} · ${activeTemplate.bpmLabelAr}`
              : 'اختر قالباً بضغطة زر لضبط اللون والإيقاع والصوت والآلات تلقائياً'}
          </div>
        </div>
        <span className="shrink-0 text-[#D4A853] p-1">
          {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
        </span>
      </button>

      {!collapsed && (
        <div className="px-4 sm:px-5 pb-4 pt-1 border-t border-[#1A1E2B]">
          {/* Horizontal swipe strip on mobile, crisp 3-col grid on desktop */}
          <div className="flex gap-2.5 overflow-x-auto pb-1.5 snap-x snap-mandatory md:grid md:grid-cols-3 md:overflow-visible">
            {LYRIA_OCCASION_TEMPLATES.map((tpl) => {
              const isSelected = selectedTemplateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onApplyTemplate(tpl)}
                  className={`snap-start shrink-0 w-[236px] md:w-auto min-h-[96px] rounded-xl border p-3.5 text-start transition-colors flex flex-col justify-between gap-2 cursor-pointer disabled:opacity-50 ${
                    isSelected
                      ? 'border-[#D4A853] bg-[#19150E]'
                      : 'border-[#222737] bg-[#121622] hover:border-[#D4A853]/55'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#F5F2EB] truncate">
                        {tpl.titleAr}
                      </span>
                      {isSelected && <Check className="w-4 h-4 text-[#D4A853] shrink-0" />}
                    </div>
                    <p className="text-[11px] text-[#A9A295] leading-relaxed line-clamp-2">
                      {tpl.subtitleAr}
                    </p>
                  </div>

                  {/* Zero-pill clean unboxed metadata line */}
                  <div className="text-[10px] text-[#8E93A2] flex items-center gap-1.5 tabular-nums truncate">
                    <span className="text-[#D4A853] font-semibold">{tpl.occasionTagAr}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{tpl.bpmLabelAr}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};

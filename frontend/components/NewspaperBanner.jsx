'use client';

import React from 'react';
import { Newspaper, ChevronRight, Volume2, Sparkles, FileText } from 'lucide-react';

export default function NewspaperBanner({ newspaperData, onOpenNewspaperModal, speakAIVoicePrompt }) {
  if (!newspaperData) return null;

  const { edition_name, date_str, stories = {}, bulletin_audio_script } = newspaperData;
  const expiryStory = stories.expiry_headline || {};
  const fastStory = stories.fast_movers_headline || {};
  const udhaarStory = stories.udhaar_headline || {};

  return (
    <div
      onClick={onOpenNewspaperModal}
      className="cursor-pointer bg-white border border-gray-200 rounded-xl p-4 shadow-sm hover:shadow-md hover:border-blue-200 transition-all duration-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-gray-900 font-sans"
    >
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-900 flex items-center justify-center shrink-0 border border-blue-200 shadow-sm">
          <Newspaper className="w-6 h-6" />
        </div>

        <div className="flex flex-col">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-extrabold uppercase tracking-widest px-2 py-0.5 bg-blue-100 text-blue-900 rounded border border-blue-200">
              दैनिक दुकान समाचार
            </span>
            <span className="text-[11px] font-bold text-gray-500">
              {date_str || '4 अक्टूबर 2026'} | दैनिक संस्करण: SHOP001
            </span>
          </div>

          <p className="text-sm font-extrabold text-gray-900 mt-1 line-clamp-1 leading-snug">
            {expiryStory.title ? `${expiryStory.title} — ${fastStory.title || ''}` : 'आज की मुख्य ख़बरें पढ़ें'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
        {bulletin_audio_script && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (speakAIVoicePrompt) speakAIVoicePrompt(bulletin_audio_script);
            }}
            className="px-3 py-2 rounded-lg bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-200 font-bold text-xs flex items-center gap-1.5 transition-colors"
            title="समाचार वाचक ऑडियो सुनें"
          >
            <Volume2 className="w-4 h-4 text-gray-500" />
            <span className="hidden md:inline">समाचार वाचक</span>
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenNewspaperModal();
          }}
          className="w-full sm:w-auto px-4 py-2.5 rounded-lg bg-blue-900 hover:bg-blue-950 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm transition-colors"
        >
          <span>अखबार पढ़ें</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

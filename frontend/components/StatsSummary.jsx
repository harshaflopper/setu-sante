import React from 'react';
import { BookOpen } from 'lucide-react';

export default function StatsSummary({ totalItems = 0, stockValue = 0, matchedCount = 0, onOpenSalesModal }) {
  return (
    <div className="grid grid-cols-4 gap-2 text-xs">
      <div className="bg-white p-2.5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
        <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">Total Items</span>
        <span className="font-heading font-extrabold text-base text-slate-900 mt-0.5">{totalItems}</span>
      </div>

      <div className="bg-white p-2.5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
        <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">Stock Value</span>
        <span className="font-heading font-extrabold text-base text-emerald-700 mt-0.5">₹{stockValue.toLocaleString()}</span>
      </div>

      <div className="bg-white p-2.5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
        <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">AI Catalog Sync</span>
        <span className="font-heading font-extrabold text-base text-slate-900 mt-0.5">{matchedCount}</span>
      </div>

      {/* SALES REGISTER BUTTON - EXCLUSIVELY BESIDE AI CATALOG SYNC */}
      <button
        type="button"
        onClick={onOpenSalesModal}
        className="bg-amber-800 hover:bg-amber-900 text-white p-2.5 rounded-2xl border border-amber-700 shadow-sm flex flex-col justify-between text-left transition-all active:scale-95"
        title="Open Sales & Bills Register"
      >
        <div className="flex items-center gap-1 text-[10px] font-extrabold text-amber-300 uppercase tracking-wider">
          <BookOpen className="w-3.5 h-3.5 text-amber-300 flex-shrink-0" />
          <span>Sales Register</span>
        </div>
        <span className="font-heading font-extrabold text-xs text-amber-100 mt-0.5">View Bills ➔</span>
      </button>
    </div>
  );
}

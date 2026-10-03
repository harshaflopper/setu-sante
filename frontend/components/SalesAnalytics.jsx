'use client';

import React, { useState, useEffect } from 'react';
import { BookOpen, Receipt, Calendar, TrendingUp, Wallet, DollarSign, Search, MessageSquare, Check, Phone, User, Package, ArrowUpRight, Filter, ChevronRight } from 'lucide-react';

const API_BASE = 'http://localhost:8000/api/v1';

export default function SalesAnalytics({ shopId = 'SHOP001', products = [], onClose = null }) {
  const [period, setPeriod] = useState('today'); // 'today' | 'week' | 'month' | 'all'
  const [analyticsData, setAnalyticsData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [mobileInput, setMobileInput] = useState('');
  const [isSendingSms, setIsSendingSms] = useState(false);
  const [smsSuccessMsg, setSmsSuccessMsg] = useState(null);

  useEffect(() => {
    fetchAnalytics(period);
  }, [period]);

  async function fetchAnalytics(selectedPeriod) {
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/analytics/sales?shop_id=${shopId}&period=${selectedPeriod}`);
      if (res.ok) {
        const data = await res.json();
        setAnalyticsData(data);
      }
    } catch (e) {
      console.warn('Failed to fetch sales analytics:', e);
    } finally {
      setIsLoading(false);
    }
  }

  const handleAddPhoneAndSendSms = async (billId, custName) => {
    if (!mobileInput || mobileInput.trim().length < 10) return;
    setIsSendingSms(true);
    setSmsSuccessMsg(null);

    try {
      const res = await fetch(`${API_BASE}/bills/add-phone-and-send-sms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shop_id: shopId,
          phone: mobileInput.trim(),
          bill_id: billId,
          customer_name: custName
        })
      });

      if (res.ok) {
        const data = await res.json();
        setSmsSuccessMsg(`Vendel SMS Sent to ${mobileInput.trim()}!`);
        if (selectedReceipt) {
          setSelectedReceipt(prev => ({
            ...prev,
            customer_phone: mobileInput.trim(),
            sms_status: 'SENT'
          }));
        }
        await fetchAnalytics(period);
      }
    } catch (e) {
      console.error('Error sending receipt SMS:', e);
    } finally {
      setIsSendingSms(false);
    }
  };

  const receipts = analyticsData?.receipts || [];
  const filteredReceipts = receipts.filter(r => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (r.customer_name || '').toLowerCase().includes(q) ||
      (r.id || r.bill_id || '').toLowerCase().includes(q) ||
      (r.customer_phone || '').includes(q)
    );
  });

  const totalStockCount = products.reduce((sum, item) => sum + (parseFloat(item.quantity) || 0), 0);
  const totalStockValue = products.reduce((sum, item) => sum + ((parseFloat(item.selling_price) || 0) * (parseFloat(item.quantity) || 0)), 0);

  return (
    <div className="flex flex-col gap-4 animate-in fade-in">
      {/* HEADER BANNER - BAHI KHATA PEN-PAPER REGISTER NOTEBOOK STYLE */}
      <div className="bg-gradient-to-r from-amber-900 to-amber-950 text-white p-4 rounded-2xl border border-amber-800 shadow-md flex flex-col gap-1">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-heading font-extrabold text-base">
            <BookOpen className="w-5 h-5 text-amber-400" />
            <span>दुकान बिक्री व पर्ची खाता (Bahi Khata Register)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-extrabold text-amber-300 bg-amber-900/80 px-2.5 py-1 rounded-full border border-amber-700">
              Pen-Paper Register Numbers
            </span>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-2.5 py-1 bg-amber-800 hover:bg-amber-700 text-amber-100 font-extrabold rounded-lg text-xs border border-amber-600 transition-all"
              >
                Close ✕
              </button>
            )}
          </div>
        </div>
        <p className="text-xs text-amber-200 font-medium">
          Pure daily, weekly & monthly numbers. View past itemized bills & dispatch Vendel SMS.
        </p>
      </div>

      {/* TIME PERIOD SELECTOR TABS */}
      <div className="grid grid-cols-4 bg-slate-100 p-1.5 rounded-2xl border border-slate-200 gap-1 text-xs">
        <button
          type="button"
          onClick={() => setPeriod('today')}
          className={`py-2 px-1.5 rounded-xl font-extrabold transition-all flex items-center justify-center gap-1 ${
            period === 'today'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 font-bold'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>Aaj (आज)</span>
        </button>

        <button
          type="button"
          onClick={() => setPeriod('week')}
          className={`py-2 px-1.5 rounded-xl font-extrabold transition-all flex items-center justify-center gap-1 ${
            period === 'week'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 font-bold'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>Is Hafte</span>
        </button>

        <button
          type="button"
          onClick={() => setPeriod('month')}
          className={`py-2 px-1.5 rounded-xl font-extrabold transition-all flex items-center justify-center gap-1 ${
            period === 'month'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 font-bold'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Is Mahine</span>
        </button>

        <button
          type="button"
          onClick={() => setPeriod('all')}
          className={`py-2 px-1.5 rounded-xl font-extrabold transition-all flex items-center justify-center gap-1 ${
            period === 'all'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 font-bold'
          }`}
        >
          <Filter className="w-3.5 h-3.5" />
          <span>Kul (All)</span>
        </button>
      </div>

      {/* NUMBERS-ONLY DUKANDAR REGISTER METRIC CARDS */}
      {isLoading ? (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 flex items-center justify-center gap-2 text-slate-500 font-bold text-xs">
          <div className="w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
          <span>Opening Bahi-Khata Register...</span>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {/* TOTAL KUL SALE */}
          <div className="bg-white p-3.5 rounded-2xl border-2 border-emerald-500 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-900">Kul Sales (कुल बिक्री)</span>
              <DollarSign className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-2">
              <span className="text-xl font-heading font-black text-emerald-700">
                ₹{(analyticsData?.total_sales || 0).toLocaleString('en-IN')}
              </span>
              <p className="text-[10px] text-slate-500 font-bold mt-0.5">Cash + Udhaar Total</p>
            </div>
          </div>

          {/* NAGAD CASH RECEIVED */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">Nagad (नगद जमा)</span>
              <Wallet className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-2">
              <span className="text-xl font-heading font-black text-slate-900">
                ₹{(analyticsData?.cash_sales || 0).toLocaleString('en-IN')}
              </span>
              <p className="text-[10px] text-emerald-700 font-bold mt-0.5">Direct Cash in Hand</p>
            </div>
          </div>

          {/* UDHAAR KHATA ADDED */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900">Udhaar (उधार खाता)</span>
              <Wallet className="w-4 h-4 text-amber-600" />
            </div>
            <div className="mt-2">
              <span className="text-xl font-heading font-black text-amber-700">
                ₹{(analyticsData?.udhaar_sales || 0).toLocaleString('en-IN')}
              </span>
              <p className="text-[10px] text-amber-700 font-bold mt-0.5">Added to Ledger</p>
            </div>
          </div>

          {/* TOTAL BILLS PARCHI COUNT */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">Parchiyan (कुल बिल)</span>
              <Receipt className="w-4 h-4 text-slate-600" />
            </div>
            <div className="mt-2">
              <span className="text-xl font-heading font-black text-slate-900">
                {analyticsData?.total_bills_count || 0} Bills
              </span>
              <p className="text-[10px] text-slate-500 font-bold mt-0.5">Total Bills Generated</p>
            </div>
          </div>
        </div>
      )}

      {/* CURRENT INVENTORY STOCK CASE CARD */}
      <div className="bg-emerald-50 border border-emerald-300 p-3.5 rounded-2xl flex items-center justify-between text-xs shadow-xs">
        <div className="flex items-center gap-2">
          <Package className="w-4 h-4 text-emerald-700 flex-shrink-0" />
          <div>
            <span className="font-extrabold text-emerald-950">Dukan Current Stock Case:</span>
            <span className="text-slate-600 ml-1.5 font-bold">{totalStockCount} Total Items in Shop</span>
          </div>
        </div>
        <div className="text-right">
          <span className="text-[10px] font-bold text-emerald-800 uppercase block">Stock Market Value</span>
          <span className="font-heading font-black text-emerald-900 text-sm">₹{totalStockValue.toLocaleString('en-IN')}</span>
        </div>
      </div>

      {/* ITEMIZED BILL REGISTER BOOK (PARCHI KHATA) */}
      <div className="bg-white p-4 rounded-2xl border-2 border-slate-200 shadow-sm flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-emerald-600" />
            <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
              Parchi Bill Register ({filteredReceipts.length})
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customer or bill ID..."
              className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-emerald-600 w-full sm:w-64"
            />
          </div>
        </div>

        {filteredReceipts.length === 0 ? (
          <div className="p-8 text-center text-xs font-bold text-slate-400 border border-dashed border-slate-200 rounded-xl">
            No bills registered in this period yet.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {filteredReceipts.map((r, idx) => (
              <div
                key={idx}
                className="p-3 bg-slate-50 hover:bg-emerald-50/60 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between text-xs transition-all gap-2"
              >
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-slate-900 text-sm">{r.customer_name || 'Cash Customer'}</span>
                    <span className="text-[10px] font-mono text-slate-500 font-bold">#{r.id || r.bill_id || `BILL-${idx+1}`}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-600 font-medium flex-wrap">
                    <span>{r.created_at ? new Date(r.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Today'}</span>
                    {r.customer_phone ? (
                      <span className="text-emerald-700 font-bold">• {r.customer_phone}</span>
                    ) : (
                      <span className="text-amber-700 font-bold">• No Mobile</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 border-t sm:border-t-0 border-slate-200 pt-2 sm:pt-0">
                  <div className="text-left sm:text-right">
                    <span className="font-heading font-black text-slate-900 text-sm block">₹{r.total_amount || 0}</span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                      r.payment_mode === 'UDHAAR'
                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    }`}>
                      {r.payment_mode === 'UDHAAR' ? `Udhaar (₹${r.udhaar_amount})` : 'Paid Cash'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedReceipt(r);
                      setMobileInput(r.customer_phone || '');
                      setSmsSuccessMsg(null);
                    }}
                    className="px-3 py-1.5 bg-white hover:bg-emerald-700 hover:text-white text-slate-800 rounded-xl border border-slate-300 text-xs font-extrabold flex items-center gap-1 shadow-xs transition-all"
                  >
                    <span>View Bill</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* STORED RECEIPT DETAIL MODAL */}
      {selectedReceipt && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl border-2 border-emerald-600 p-5 shadow-2xl max-w-md w-full flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2 text-emerald-900 font-extrabold text-base">
                <Receipt className="w-5 h-5 text-emerald-600" />
                <span>Digital Bill Receipt</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                className="text-xs font-bold text-slate-500 hover:text-slate-900 p-1"
              >
                Close
              </button>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col gap-1 text-xs">
              <div className="flex items-center justify-between font-bold">
                <span className="text-slate-800 font-extrabold">{selectedReceipt.customer_name || 'Cash Customer'}</span>
                <span className="text-emerald-700 font-black text-sm">₹{selectedReceipt.total_amount}</span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                <span>Bill ID: {selectedReceipt.id || selectedReceipt.bill_id}</span>
                <span>Payment: {selectedReceipt.payment_mode}</span>
              </div>
            </div>

            {/* VENDEL SMS DISPATCH FORM */}
            <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 flex flex-col gap-2 text-xs">
              <span className="font-extrabold text-emerald-900 uppercase tracking-wider text-[10px]">
                Vendel SMS Digital Receipt
              </span>
              {smsSuccessMsg ? (
                <div className="p-2 bg-emerald-600 text-white rounded-lg font-bold text-xs flex items-center gap-1.5">
                  <Check className="w-4 h-4" />
                  <span>{smsSuccessMsg}</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      type="tel"
                      value={mobileInput}
                      onChange={(e) => setMobileInput(e.target.value)}
                      placeholder="Enter 10-digit Customer Mobile Number"
                      className="w-full pl-8 pr-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddPhoneAndSendSms(selectedReceipt.id || selectedReceipt.bill_id, selectedReceipt.customer_name)}
                    disabled={isSendingSms || !mobileInput || mobileInput.trim().length < 10}
                    className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold rounded-lg text-xs flex items-center gap-1 shadow-sm disabled:opacity-50"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Send SMS</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSelectedReceipt(null)}
              className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl text-xs"
            >
              Close Receipt
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

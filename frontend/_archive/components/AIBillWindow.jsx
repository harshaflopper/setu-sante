'use client';

import React, { useState } from 'react';
import CameraScanner from './CameraScanner';
import VoiceRecorder from './VoiceRecorder';
import { Sparkles, Camera, Receipt, Volume2, CheckCircle2, Check, User, Phone, MessageSquare, Tag, Wallet, AlertCircle, ArrowRight, Zap } from 'lucide-react';

export default function AIBillWindow({
  videoRef,
  canvasRef,
  workflowStep,
  capturedPhotoUrl,
  recordedAudioBlob,
  setRecordedAudioBlob,
  handleTakeSnap,
  handleAnalyzeProduct,
  handleResetToCamera,
  successToast,
  generatedBill,
  setGeneratedBill,
  speakAIVoicePrompt,
  isSubmitting,
  customerName,
  setCustomerName,
  customerPhone,
  setCustomerPhone,
  sendSms,
  setSendSms,
  discountAmount,
  setDiscountAmount,
  customUdhaarAmount,
  setCustomUdhaarAmount,
  existingCustomers = []
}) {
  // Billing Action Step Mode: 'IDLE' | 'CUSTOMER_CHECK' | 'BILL_OPTIONS'
  const [billingOptionMode, setBillingOptionMode] = useState('NORMAL');
  const [showDiscountInput, setShowDiscountInput] = useState(false);
  const [showUdhaarInput, setShowUdhaarInput] = useState(false);
  const [instantCashAmount, setInstantCashAmount] = useState('');

  // Smart Customer Profile Cross-Matching Helper (Mobile Phone Priority + Name/Base Name matching)
  const findMatchedCustomer = (name, phone, list = []) => {
    if (!list || list.length === 0) return null;
    const cleanPhone = (phone || '').replace(/\D/g, '');

    // 1. Primary Cross-Match by Mobile Phone Number
    if (cleanPhone && cleanPhone.length >= 4) {
      const pMatch = list.find(c => {
        const cPhone = (c.phone || '').replace(/\D/g, '');
        return cPhone && (cPhone === cleanPhone || (cleanPhone.length >= 10 && cPhone.endsWith(cleanPhone.slice(-10))));
      });
      if (pMatch) return pMatch;
    }

    // 2. Cross-Match by Name or Normalized Base Name (e.g. 'Ravi ji' -> 'Ravi')
    if (name && name.trim()) {
      const rawName = name.trim().toLowerCase();
      const baseName = rawName.replace(/\b(ji|bhaiya|bhai|sir|kaka|uncle|saab|babu|seth|sethji)\b/gi, '').trim();

      // Priority 2A: Exact match on name or baseName
      const exactMatch = list.find(c => {
        const cName = (c.name || '').trim().toLowerCase();
        return cName === rawName || (baseName && cName === baseName);
      });
      if (exactMatch) return exactMatch;

      // Priority 2B: Substring or Base Name match (e.g. 'Ravi' in 'Ravi Kumar')
      const baseMatch = list.find(c => {
        const cName = (c.name || '').trim().toLowerCase();
        const cBase = cName.replace(/\b(ji|bhaiya|bhai|sir|kaka|uncle|saab|babu|seth|sethji)\b/gi, '').trim();
        return baseName && cBase && (cBase === baseName || cName.includes(baseName) || baseName.includes(cBase));
      });
      if (baseMatch) return baseMatch;
    }

    return null;
  };

  const matchedCustomer = findMatchedCustomer(customerName, customerPhone, existingCustomers);
  const isCustomerInDb = !!matchedCustomer;
  const isWalkinCash = !customerName || ['cash', 'walkin', 'walk-in', 'cash customer', 'customer', 'null', 'unknown'].includes((customerName || '').trim().toLowerCase());

  // Camera Viewport Launcher State (Default closed so video does not take up permanent UI space)
  const [showCameraView, setShowCameraView] = useState(false);

  // Dynamic Receipt Calculation Helper
  const grossAmount = generatedBill ? (
    generatedBill.gross_amount ||
    (generatedBill.items || []).reduce((sum, item) => sum + (parseFloat(item.total_price || item.item_total || 0)), 0) ||
    generatedBill.total_amount
  ) : 0;

  const currentDiscount = discountAmount !== '' && discountAmount !== null ? (parseFloat(discountAmount) || 0) : (generatedBill?.discount_amount || 0);
  const currentNetTotal = Math.max(0, grossAmount - currentDiscount);

  const currentUdhaar = customUdhaarAmount !== '' && customUdhaarAmount !== null ? (parseFloat(customUdhaarAmount) || 0) : (generatedBill?.udhaar_amount || 0);
  const currentPaid = Math.max(0, currentNetTotal - currentUdhaar);

  // Post-Bill Mobile Phone Prompt State for Receipt SMS
  const [postBillPhoneInput, setPostBillPhoneInput] = useState('');
  const [isSubmittingPhone, setIsSubmittingPhone] = useState(false);
  const [phoneSubmittedToast, setPhoneSubmittedToast] = useState(null);

  const handlePostBillAddPhone = async () => {
    if (!postBillPhoneInput || postBillPhoneInput.trim().length < 10) return;
    setIsSubmittingPhone(true);
    setPhoneSubmittedToast(null);

    const cleanPhone = postBillPhoneInput.trim();
    try {
      const res = await fetch('http://localhost:8000/api/v1/bills/add-phone-and-send-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shop_id: 'SHOP001',
          phone: cleanPhone,
          bill_id: generatedBill?.bill_id || generatedBill?.id,
          customer_id: matchedCustomer?.id || generatedBill?.customer?.id,
          customer_name: customerName || matchedCustomer?.name || generatedBill?.customer_name
        })
      });

      if (res.ok) {
        const data = await res.json();
        setCustomerPhone(cleanPhone);
        setPhoneSubmittedToast(data.ai_response || `Mobile number ${cleanPhone} saved! Vendel SMS sent.`);
        setGeneratedBill(prev => ({
          ...prev,
          customer_phone: cleanPhone,
          sms_status: 'SENT (Vendel)'
        }));
      }
    } catch (e) {
      console.error('Error attaching mobile number to bill:', e);
    } finally {
      setIsSubmittingPhone(false);
    }
  };

  const hasPhone = customerPhone || matchedCustomer?.phone || generatedBill?.customer?.phone || generatedBill?.customer_phone;

  return (
    <div className="flex flex-col gap-4 animate-in fade-in">
      {/* Window Header Banner */}
      <div className="bg-gradient-to-r from-emerald-800 to-emerald-950 text-white p-4 rounded-2xl border border-emerald-700 shadow-md flex flex-col gap-1">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-heading font-extrabold text-base">
            <Receipt className="w-5 h-5 text-emerald-400" />
            <span>AI Voice Billing & Vendal SMS Window</span>
          </div>
          <span className="text-[10px] font-extrabold text-emerald-300 bg-emerald-900/60 px-2 py-0.5 rounded-full border border-emerald-700">
            Vendal Automated SMS
          </span>
        </div>
        <p className="text-xs text-emerald-200 font-medium">
          Record voice note (e.g. "Ravi ji das box tiktak") or snap photo to automatically generate bill, update stock & sync Udhaar.
        </p>
      </div>

      {/* VOICE RECORDING & CAMERA SNAP ACTION BAR */}
      <div className="bg-white p-4 rounded-2xl border-2 border-emerald-500 shadow-soft-lg flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold text-emerald-900 uppercase tracking-wider">
              Speak Bill (Voice Note)
            </span>
            <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              Hindi Voice LLM
            </span>
          </div>

          {/* COMPACT CAMERA SNAP ICON BUTTON */}
          <button
            type="button"
            onClick={() => setShowCameraView(!showCameraView)}
            title="Snap Product Photo"
            className={`px-3 py-1.5 rounded-xl border flex items-center justify-center gap-1.5 font-bold text-xs transition-all active:scale-95 ${
              showCameraView || capturedPhotoUrl
                ? 'bg-emerald-700 text-white border-emerald-800 shadow-sm'
                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
            }`}
          >
            <Camera className="w-4 h-4 text-emerald-600" />
            <span className="text-[11px] font-extrabold">Camera Snap</span>
          </button>
        </div>

        <VoiceRecorder onAudioRecorded={(blob) => setRecordedAudioBlob(blob)} />

        {recordedAudioBlob && (
          <button
            type="button"
            onClick={handleAnalyzeProduct}
            disabled={isSubmitting}
            className="w-full min-h-[50px] mt-1 bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white rounded-xl font-heading font-extrabold text-sm flex items-center justify-center gap-2 shadow-emerald-glow disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>AI Matching Inventory & Products...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-emerald-100" />
                <span>Process Spoken Voice Bill</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* COMPACT CAMERA VIEWPORT COLLAPSIBLE CARD */}
      {showCameraView && workflowStep === 'camera' && (
        <div className="flex flex-col gap-3 bg-white p-3 rounded-2xl border-2 border-emerald-400 shadow-md animate-in fade-in">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-emerald-600" />
              <span>Camera Viewport</span>
            </span>
            <button
              type="button"
              onClick={() => setShowCameraView(false)}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 underline"
            >
              Close Camera
            </button>
          </div>

          <CameraScanner videoRef={videoRef} canvasRef={canvasRef} />

          <button
            type="button"
            onClick={() => {
              handleTakeSnap();
              setShowCameraView(false);
            }}
            className="w-full min-h-[46px] bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white rounded-xl font-heading font-extrabold text-xs flex items-center justify-center gap-2 shadow-emerald-glow transition-all active:scale-[0.99]"
          >
            <Camera className="w-4 h-4 text-white" />
            <span>Snap Photo Frame</span>
          </button>
        </div>
      )}

      {/* MATCHED CUSTOMER PROFILE BANNER */}
      {matchedCustomer && (
        <div className="bg-emerald-50 border border-emerald-300 p-3 rounded-2xl flex items-center justify-between text-xs animate-in fade-in shadow-sm">
          <div className="flex items-center gap-2 font-bold text-emerald-900">
            <User className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>Matched Profile: <strong>{matchedCustomer.name}</strong></span>
          </div>
          {matchedCustomer.phone ? (
            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md border border-emerald-200">
              Mobile: {matchedCustomer.phone}
            </span>
          ) : (
            <span className="text-[10px] text-amber-700 font-bold">No Phone Saved</span>
          )}
        </div>
      )}

      {/* INSTANT CASH BILL CARD (TURANT NAGAD SALE FOR LOOSE ITEMS & KIDS) */}
      <div className="bg-white p-3.5 rounded-2xl border-2 border-emerald-500 shadow-sm flex flex-col gap-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5 font-extrabold text-slate-900 uppercase tracking-wider text-xs">
            <Zap className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>Instant Cash Bill (Turant Nagad)</span>
          </div>
          <span className="text-[10px] font-extrabold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
            0-Typing Item Sale
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <span className="absolute left-3 top-2.5 font-extrabold text-slate-400 text-sm">₹</span>
            <input
              type="number"
              value={instantCashAmount}
              onChange={(e) => setInstantCashAmount(e.target.value)}
              placeholder="Enter Sale Amount (e.g. 5)"
              className="w-full pl-7 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-extrabold text-slate-900 text-sm focus:outline-none focus:border-emerald-600"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              if (instantCashAmount && parseFloat(instantCashAmount) > 0) {
                handleQuickLooseSale && handleQuickLooseSale('Instant Cash Sale', parseFloat(instantCashAmount));
                setInstantCashAmount('');
              }
            }}
            disabled={isSubmitting || !instantCashAmount || parseFloat(instantCashAmount) <= 0}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-xs flex items-center gap-1.5 shadow-sm disabled:opacity-50 transition-all active:scale-95 min-h-[40px]"
          >
            <Zap className="w-4 h-4" />
            <span>Save Instant Bill</span>
          </button>
        </div>

        {/* Quick Amount Selector Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs">
          <span className="text-[10px] font-extrabold text-slate-400 select-none mr-1">Quick:</span>
          {[5, 10, 20, 50, 100].map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => {
                handleQuickLooseSale && handleQuickLooseSale('Instant Cash Sale', amt);
              }}
              disabled={isSubmitting}
              className="px-3 py-1 bg-slate-100 hover:bg-emerald-100 text-slate-800 font-extrabold rounded-lg border border-slate-200 text-xs transition-all active:scale-95 disabled:opacity-50"
            >
              ₹{amt}
            </button>
          ))}
        </div>
      </div>

      {/* BIG ACTION BUTTONS: DYNAMIC DISCOUNT & UDHAAR SETTLEMENT ADJUSTERS */}
      <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 flex flex-col gap-2.5 text-xs">
        <div className="flex items-center justify-between px-1">
          <span className="font-extrabold text-slate-700 uppercase tracking-wider text-[11px]">
            Billing & Settlement Options
          </span>
          <label className="flex items-center gap-1.5 cursor-pointer font-bold text-emerald-800 select-none">
            <input
              type="checkbox"
              checked={sendSms}
              onChange={(e) => setSendSms(e.target.checked)}
              className="w-3.5 h-3.5 accent-emerald-600 rounded"
            />
            <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
            <span>Send Vendal SMS</span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setShowDiscountInput(!showDiscountInput)}
            className={`py-3 px-3 rounded-xl border font-heading font-extrabold text-xs flex items-center justify-center gap-2 transition-all ${
              discountAmount || showDiscountInput
                ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                : 'bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-50'
            }`}
          >
            <Tag className="w-4 h-4" />
            <span>{discountAmount ? `Discount: ₹${discountAmount}` : 'Add Discount (Chhut)'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowUdhaarInput(!showUdhaarInput)}
            className={`py-3 px-3 rounded-xl border font-heading font-extrabold text-xs flex items-center justify-center gap-2 transition-all ${
              customUdhaarAmount || showUdhaarInput
                ? 'bg-amber-600 text-white border-amber-700 shadow-sm'
                : 'bg-white text-amber-800 border-amber-300 hover:bg-amber-50'
            }`}
          >
            <Wallet className="w-4 h-4" />
            <span>{customUdhaarAmount ? `Udhaar: ₹${customUdhaarAmount}` : 'Mark Udhaar (Khata)'}</span>
          </button>
        </div>

        {/* Conditional Discount Input Box */}
        {showDiscountInput && (
          <div className="bg-white p-2.5 rounded-xl border border-emerald-200 flex items-center gap-2 animate-in fade-in">
            <Tag className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <input
              type="number"
              value={discountAmount || ''}
              onChange={(e) => setDiscountAmount && setDiscountAmount(e.target.value)}
              placeholder="Enter Discount Amount (₹)"
              className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-900 focus:outline-none focus:border-emerald-600"
            />
          </div>
        )}

        {/* Conditional Udhaar Input Box */}
        {showUdhaarInput && (
          <div className="bg-white p-2.5 rounded-xl border border-amber-200 flex items-center gap-2 animate-in fade-in">
            <Wallet className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <input
              type="number"
              value={customUdhaarAmount || ''}
              onChange={(e) => setCustomUdhaarAmount && setCustomUdhaarAmount(e.target.value)}
              placeholder="Enter Udhaar Amount (₹)"
              className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-900 focus:outline-none focus:border-amber-600"
            />
          </div>
        )}
      </div>

      {/* COMPACT CAMERA LAUNCHER BUTTON & COLLAPSIBLE VIEWPORT */}
      {workflowStep === 'camera' && (
        <div className="flex flex-col gap-2">
          {!showCameraView ? (
            <button
              type="button"
              onClick={() => setShowCameraView(true)}
              className="w-full py-3.5 bg-white hover:bg-slate-50 text-slate-800 rounded-2xl font-heading font-extrabold text-xs flex items-center justify-center gap-2 border-2 border-dashed border-emerald-500 shadow-sm transition-all active:scale-[0.99]"
            >
              <Camera className="w-4 h-4 text-emerald-600" />
              <span>Snap Product Photo (Open Camera Viewport)</span>
            </button>
          ) : (
            <div className="flex flex-col gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-sm animate-in fade-in">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-extrabold text-slate-700">Camera Product Snap</span>
                <button
                  type="button"
                  onClick={() => setShowCameraView(false)}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 underline"
                >
                  Close Camera
                </button>
              </div>

              <CameraScanner videoRef={videoRef} canvasRef={canvasRef} />

              <button
                type="button"
                onClick={() => {
                  handleTakeSnap();
                  setShowCameraView(false);
                }}
                className="w-full min-h-[50px] bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white rounded-xl font-heading font-extrabold text-sm flex items-center justify-center gap-2 shadow-emerald-glow transition-all active:scale-[0.99]"
              >
                <Camera className="w-4 h-4 text-white" />
                <span>Snap Photo for AI Bill</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* PHOTO SNAPPED PREVIEW & AI PROCESS BUTTON */}
      {(workflowStep === 'snapped' || workflowStep === 'analyzing') && (
        <div className="flex flex-col gap-3 bg-white p-4 rounded-2xl border-2 border-emerald-500 shadow-md">
          {capturedPhotoUrl && (
            <div className="flex items-center gap-3 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
              <div className="w-20 h-20 rounded-lg overflow-hidden bg-slate-900 border border-slate-200 flex-shrink-0">
                <img src={capturedPhotoUrl} alt="Snapped Product" className="w-full h-full object-cover" />
              </div>
              <div className="flex flex-col justify-center gap-0.5">
                <span className="text-xs font-extrabold text-emerald-800 uppercase tracking-wider">Product Frame Captured</span>
                <span className="text-xs text-slate-600 font-medium">Ready for AI Vision Matching & Billing</span>
                <button
                  type="button"
                  onClick={() => {
                    handleResetToCamera();
                    setShowCameraView(true);
                  }}
                  className="text-xs font-bold text-slate-500 hover:text-emerald-700 text-left underline mt-1"
                >
                  Retake Photo
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleAnalyzeProduct}
            disabled={workflowStep === 'analyzing'}
            className="w-full min-h-[54px] bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white rounded-xl font-heading font-extrabold text-sm flex items-center justify-center gap-2 shadow-emerald-glow disabled:opacity-50 transition-all active:scale-[0.99]"
          >
            {workflowStep === 'analyzing' ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Processing AI Bill & Deducting Stock...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-emerald-100" />
                <span>{recordedAudioBlob ? 'Process Photo + Spoken Voice Bill' : 'Analyze Photo & Generate Bill'}</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* LIVE SUCCESS TOAST */}
      {successToast && (
        <div className="bg-emerald-50 border-2 border-emerald-500 rounded-2xl p-4 flex items-center gap-3 text-emerald-900 font-bold text-sm shadow-sm animate-in fade-in">
          <CheckCircle2 className="w-6 h-6 text-emerald-600 flex-shrink-0" />
          <span>{successToast}</span>
        </div>
      )}

      {/* DYNAMIC DIGITAL BILL RECEIPT CARD */}
      {generatedBill && (
        <div className="bg-white rounded-2xl border-2 border-emerald-600 p-4 shadow-md flex flex-col gap-3 animate-in fade-in">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <div className="flex items-center gap-2 text-emerald-800 font-extrabold font-heading text-base">
              <Receipt className="w-5 h-5 text-emerald-600" />
              <span>Kirana Digital Receipt</span>
            </div>
            <div className="flex items-center gap-2">
              {generatedBill.sms_status && (
                <span className="text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <MessageSquare className="w-3 h-3" />
                  <span>Vendal SMS: {generatedBill.sms_status}</span>
                </span>
              )}
              <span className="text-xs font-bold text-slate-500 font-mono">
                {generatedBill.bill_id || 'BILL-NEW'}
              </span>
            </div>
          </div>

          {(generatedBill.customer || generatedBill.customer_name || matchedCustomer) && (
            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
              <div>
                <span className="font-extrabold text-slate-800">
                  {matchedCustomer?.name || generatedBill.customer?.name || generatedBill.customer_name}
                </span>
                {hasPhone && (
                  <span className="text-slate-500 ml-2 font-bold">
                    ({customerPhone || matchedCustomer?.phone || generatedBill.customer?.phone || generatedBill.customer_phone})
                  </span>
                )}
              </div>
              <div className="font-bold text-emerald-700">
                {currentUdhaar > 0 ? (
                  <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    Udhaar Added: ₹{currentUdhaar}
                  </span>
                ) : (
                  <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    Paid in Cash: ₹{currentPaid}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* POST-BILL MOBILE NUMBER PROMPT POP-UP MODAL (IF NO PHONE SAVED) */}
          {!hasPhone && (
            <div className="bg-amber-50 border-2 border-amber-400 p-3.5 rounded-2xl flex flex-col gap-2.5 shadow-sm animate-in fade-in">
              <div className="flex items-center gap-2 text-amber-900 font-extrabold text-xs uppercase tracking-wider">
                <Phone className="w-4 h-4 text-amber-600 flex-shrink-0 animate-pulse" />
                <span>Add Customer Mobile Number for Vendel Digital SMS</span>
              </div>
              <p className="text-xs text-amber-800 font-medium">
                Receipt generated! Enter customer mobile number to dispatch instant digital receipt via Vendel SMS.
              </p>

              {phoneSubmittedToast ? (
                <div className="p-2 bg-emerald-600 text-white rounded-xl font-bold text-xs flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  <span>{phoneSubmittedToast}</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="tel"
                      value={postBillPhoneInput}
                      onChange={(e) => setPostBillPhoneInput(e.target.value)}
                      placeholder="Enter 10-Digit Mobile Number"
                      className="w-full pl-9 pr-3 py-2 bg-white border border-amber-300 rounded-xl font-extrabold text-slate-900 text-xs focus:outline-none focus:border-amber-600"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handlePostBillAddPhone}
                    disabled={isSubmittingPhone || !postBillPhoneInput || postBillPhoneInput.trim().length < 10}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-extrabold rounded-xl text-xs flex items-center gap-1.5 shadow-sm disabled:opacity-50 transition-all active:scale-95 min-h-[38px]"
                  >
                    {isSubmittingPhone ? (
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <MessageSquare className="w-4 h-4" />
                        <span>Save & Send SMS</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          {generatedBill.items && generatedBill.items.length > 0 && (
            <div className="flex flex-col gap-1 text-xs">
              <div className="grid grid-cols-12 font-bold text-slate-500 border-b border-slate-100 pb-1">
                <span className="col-span-6">Item</span>
                <span className="col-span-2 text-center">Qty</span>
                <span className="col-span-2 text-right">Rate</span>
                <span className="col-span-2 text-right">Total</span>
              </div>
              {generatedBill.items.map((item, idx) => (
                <div key={idx} className="grid grid-cols-12 font-medium text-slate-800 py-1 border-b border-slate-50">
                  <span className="col-span-6 font-bold truncate">{item.product_name || item.name}</span>
                  <span className="col-span-2 text-center text-slate-600">{item.quantity} {item.unit || 'pkt'}</span>
                  <span className="col-span-2 text-right text-slate-600">₹{item.unit_price || item.rate || 0}</span>
                  <span className="col-span-2 text-right font-extrabold text-slate-900">₹{item.total_price || item.item_total || 0}</span>
                </div>
              ))}
            </div>
          )}

          {currentDiscount > 0 && (
            <div className="flex items-center justify-between text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1.5 rounded-lg border border-emerald-200">
              <span>Discount Applied</span>
              <span>- ₹{currentDiscount}</span>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-slate-200 pt-2 font-extrabold text-slate-900 text-sm">
            <span>Grand Total (Net Amount)</span>
            <span className="text-emerald-700 text-lg">₹{currentNetTotal}</span>
          </div>

          <div className="flex gap-2 mt-1">
            <button
              type="button"
              onClick={() => setGeneratedBill(null)}
              className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>Close Receipt</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

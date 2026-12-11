'use client';

import React, { useState } from 'react';
import { ShoppingBag, Store, User, MapPin, ArrowRight } from 'lucide-react';

export default function RoleSelectionModal({ isOpen, onSelectCustomer, onSelectDukandar }) {
  const [selectedRole, setSelectedRole] = useState('CUSTOMER');
  
  // Customer Form State
  const [customerName, setCustomerName] = useState('');
  const [customerLocation, setCustomerLocation] = useState('Main Road, Sector 3, Village Market');
  const [isDetectingLocation, setIsDetectingLocation] = useState(false);

  // Dukandar Form State
  const [shopName, setShopName] = useState('SHOP001');
  const [ownerName, setOwnerName] = useState('');

  if (!isOpen) return null;

  const handleDetectGPS = () => {
    setIsDetectingLocation(true);
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setIsDetectingLocation(false);
          setCustomerLocation(`Lat ${pos.coords.latitude.toFixed(2)}, Lng ${pos.coords.longitude.toFixed(2)} (Sector 3)`);
        },
        () => {
          setIsDetectingLocation(false);
          setCustomerLocation('Sector 3, Village Market, Main Road');
        }
      );
    } else {
      setIsDetectingLocation(false);
    }
  };

  const handleSubmitCustomer = (e) => {
    e.preventDefault();
    onSelectCustomer({ name: customerName.trim() || 'Rahul Sharma', location: customerLocation });
  };

  const handleSubmitDukandar = (e) => {
    e.preventDefault();
    onSelectDukandar({ shopId: shopName.trim() || 'SHOP001', ownerName: ownerName.trim() || 'Ramji Sharma' });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in">
      <div className="bg-white w-full max-w-[420px] rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-2xl flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
        
        {/* APP BRANDING HEADER */}
        <div className="flex flex-col items-center text-center gap-1.5">
          <div className="w-12 h-12 bg-emerald-600 text-white rounded-2xl flex items-center justify-center shadow-emerald-glow mb-0.5">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <h2 className="font-heading font-black text-xl text-slate-900 tracking-tight">
            Welcome to LastDukan
          </h2>
          <p className="text-xs font-semibold text-slate-500">
            Select your account type to proceed
          </p>
        </div>

        {/* MOBILE ROLE SELECTION TOGGLE */}
        <div className="grid grid-cols-2 gap-2.5 bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
          <button
            type="button"
            onClick={() => setSelectedRole('CUSTOMER')}
            className={`p-3 rounded-xl flex flex-col items-center text-center gap-1.5 transition-all ${
              selectedRole === 'CUSTOMER'
                ? 'bg-white text-emerald-700 shadow-sm border border-emerald-500 font-extrabold'
                : 'text-slate-600 hover:text-slate-900 font-bold'
            }`}
          >
            <User className="w-5 h-5 text-emerald-600" />
            <span className="text-xs">Customer</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedRole('DUKANDAR')}
            className={`p-3 rounded-xl flex flex-col items-center text-center gap-1.5 transition-all ${
              selectedRole === 'DUKANDAR'
                ? 'bg-slate-900 text-amber-400 shadow-sm font-extrabold'
                : 'text-slate-600 hover:text-slate-900 font-bold'
            }`}
          >
            <Store className="w-5 h-5 text-amber-400" />
            <span className="text-xs">Shopkeeper</span>
          </button>
        </div>

        {/* ONBOARDING FORM */}
        {selectedRole === 'CUSTOMER' ? (
          <form onSubmit={handleSubmitCustomer} className="flex flex-col gap-3.5 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <span className="text-[11px] font-black text-slate-500 uppercase tracking-wider">
              Customer Details
            </span>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-extrabold text-slate-700">Your Name</label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Rahul Sharma"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-slate-700">Delivery Location</label>
                <button
                  type="button"
                  onClick={handleDetectGPS}
                  className="text-[11px] font-extrabold text-emerald-700 hover:underline flex items-center gap-1"
                >
                  <MapPin className="w-3 h-3" />
                  <span>{isDetectingLocation ? 'GPS...' : 'Allow GPS'}</span>
                </button>
              </div>
              <input
                type="text"
                required
                value={customerLocation}
                onChange={(e) => setCustomerLocation(e.target.value)}
                placeholder="e.g. Main Road, Sector 3, Village Market"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[46px] bg-emerald-600 hover:bg-emerald-700 text-white font-heading font-extrabold text-sm rounded-xl flex items-center justify-center gap-2 shadow-md transition-all mt-1"
            >
              <span>Enter Customer App</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmitDukandar} className="flex flex-col gap-3.5 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <span className="text-[11px] font-black text-slate-500 uppercase tracking-wider">
              Dukandar Details
            </span>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-extrabold text-slate-700">Shop Name / ID</label>
              <input
                type="text"
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="e.g. SHOP001 or Sri Lakshmi Kirana"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-extrabold text-slate-700">Owner Name</label>
              <input
                type="text"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="e.g. Ramji Sharma"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[46px] bg-slate-900 hover:bg-slate-800 text-white font-heading font-extrabold text-sm rounded-xl flex items-center justify-center gap-2 shadow-md transition-all mt-1"
            >
              <span>Enter Dukandar AI Suite</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

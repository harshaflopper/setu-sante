import React from 'react';
import { ShoppingBag, User, Store, LogOut } from 'lucide-react';

export default function Navbar({ currentRole = 'CUSTOMER', shopId = 'SHOP001', userInfo, onLogout }) {
  return (
    <header className="flex items-center justify-between bg-white px-3.5 py-3 rounded-2xl border border-gray-200 shadow-sm shrink-0">
      
      {/* MOBILE BRANDING */}
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 bg-blue-900 text-white rounded-xl flex items-center justify-center shrink-0">
          <ShoppingBag className="w-4.5 h-4.5" />
        </div>
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5">
            <h1 className="font-heading font-black text-lg text-gray-900 leading-none">LastDukan</h1>
            <span className="text-[9px] font-black uppercase tracking-wider bg-blue-100 text-blue-900 px-1.5 py-0.5 rounded border border-blue-200">
              {currentRole === 'CUSTOMER' ? 'Customer' : 'Dukandar'}
            </span>
          </div>
          <span className="text-[10px] font-bold text-gray-500 mt-0.5">
            {currentRole === 'CUSTOMER' ? 'Hyperlocal Search' : 'AI Shop Suite'}
          </span>
        </div>
      </div>

      {/* MOBILE USER BADGE & LOG OUT */}
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1 text-[11px] font-extrabold text-gray-800 bg-gray-50 px-2.5 py-1 rounded-xl border border-gray-200 max-w-[110px] truncate">
          {currentRole === 'CUSTOMER' ? (
            <>
              <User className="w-3.5 h-3.5 text-gray-600 shrink-0" />
              <span className="truncate">{userInfo?.name || 'Customer'}</span>
            </>
          ) : (
            <>
              <Store className="w-3.5 h-3.5 text-gray-600 shrink-0" />
              <span className="truncate">{userInfo?.ownerName || 'Owner'}</span>
            </>
          )}
        </div>

        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            className="p-1.5 rounded-xl bg-white hover:bg-gray-100 text-gray-500 border border-gray-200 transition-colors shrink-0"
            title="Log Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>
    </header>
  );
}

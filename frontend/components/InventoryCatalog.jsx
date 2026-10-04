'use client';

import React, { useState } from 'react';
import { Search, Plus, Minus, Package, AlertTriangle } from 'lucide-react';

export default function InventoryCatalog({ products = [], onUpdateStock }) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredProducts = products.filter(p =>
    (p.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (p.barcode || '').includes(searchQuery)
  );

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 flex flex-col gap-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 text-gray-900 font-heading font-bold text-lg">
          <Package className="w-5 h-5 text-blue-900" />
          <h2>Shop Inventory Catalog</h2>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-blue-900 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-full font-extrabold">
            {products.length} Items Sync Live
          </span>
        </div>
      </div>

          <div className="relative w-full">
            <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search items by name..."
              className="w-full min-h-[44px] pl-10 pr-3.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:border-blue-900 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-2.5">
            {filteredProducts.length === 0 ? (
              <div className="py-8 text-center text-gray-400 text-sm italic">
                No items in shop inventory catalog yet. Take a snap in the AI Camera tab!
              </div>
            ) : (
              filteredProducts.map((p, idx) => {
                const isLowStock = parseFloat(p.quantity) <= 3;
                return (
                  <div key={p.id || idx} className={`flex items-center justify-between p-3.5 bg-white border rounded-xl transition-all ${
                    isLowStock ? 'border-red-300 bg-red-50' : 'border-gray-200'
                  }`}>
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-gray-900">{p.name}</span>
                        {isLowStock && (
                          <span className="text-[10px] font-extrabold text-red-800 bg-red-100 border border-red-300 px-2 py-0.5 rounded-md flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            Low Stock ({p.quantity})
                          </span>
                        )}
                        {p.expiry_date && (
                          <span className="text-[10px] font-bold text-gray-700 bg-gray-100 border border-gray-200 px-2 py-0.5 rounded-md">
                            Exp: {p.expiry_date}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-gray-500 font-medium">
                        Stock: <strong className="text-gray-900">{p.quantity} {p.unit || 'units'}</strong> | Price: <strong className="text-blue-900">₹{p.selling_price}</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1 bg-gray-50 p-1 rounded-xl border border-gray-200 shadow-sm">
                        {/* Quick Sale (-1) */}
                        <button
                          type="button"
                          title="Quick Bikri (-1)"
                          onClick={() => onUpdateStock && onUpdateStock(p.id, Math.max(0, parseFloat(p.quantity) - 1))}
                          className="w-8 h-8 rounded-lg bg-white hover:bg-red-50 text-red-600 font-extrabold flex items-center justify-center text-sm border border-gray-200 hover:border-red-200 transition-colors"
                        >
                          -1
                        </button>

                        <span className="text-xs font-extrabold text-gray-900 px-1 text-center min-w-[24px]">
                          {p.quantity}
                        </span>

                        {/* Quick Restock (+1) */}
                        <button
                          type="button"
                          title="Quick Restock (+1)"
                          onClick={() => onUpdateStock && onUpdateStock(p.id, parseFloat(p.quantity) + 1)}
                          className="w-8 h-8 rounded-lg bg-white hover:bg-green-50 text-green-700 font-extrabold flex items-center justify-center text-sm border border-gray-200 hover:border-green-200 transition-colors"
                        >
                          +1
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
    </div>
  );
}


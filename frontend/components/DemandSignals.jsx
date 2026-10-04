import React, { useState, useEffect } from 'react';
import { TrendingUp, MapPin, Search, Globe, ChevronRight } from 'lucide-react';

export default function DemandSignals({ shopId }) {
  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDemandInsights();
  }, [shopId]);

  const fetchDemandInsights = async () => {
    setLoading(true);
    try {
      const res = await fetch(`http://localhost:8000/api/v1/insights/demand?shop_id=${shopId}`);
      if (res.ok) {
        const data = await res.json();
        setInsights(data);
      }
    } catch (e) {
      console.error('Error fetching demand insights', e);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-6 flex items-center justify-center h-48 animate-pulse">
        <p className="text-gray-400 font-medium text-sm">बाज़ार की मांग का विश्लेषण किया जा रहा है...</p>
      </div>
    );
  }

  if (!insights) return null;

  return (
    <div className="flex flex-col gap-4">
      {/* HEADER */}
      <div className="bg-blue-900 rounded-2xl border border-blue-800 p-5 shadow-sm text-white">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-blue-300" />
          बाज़ार की मांग (Local Demand Signals)
        </h2>
        <p className="text-blue-100 text-xs mt-1 opacity-90">
          आपके इलाके के ग्राहक क्या खोज रहे हैं, जो आपकी दुकान में नहीं है।
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        
        {/* CATEGORY 1: Frequently Searched */}
        {insights.frequently_searched?.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col gap-3">
            <div className="flex items-center gap-2 text-blue-900 border-b border-gray-100 pb-2">
              <Search className="w-4 h-4" />
              <h3 className="font-bold text-sm">लगातार खोजे जा रहे आइटम</h3>
            </div>
            <div className="flex flex-col gap-3">
              {insights.frequently_searched.map((item, i) => (
                <div key={i} className="flex flex-col gap-1.5 p-3 rounded-lg bg-gray-50 border border-gray-100">
                  <p className="text-gray-800 font-semibold text-xs leading-relaxed">{item.title}</p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-green-700 font-medium text-[10px] bg-green-50 px-2 py-0.5 rounded uppercase tracking-wide">
                      {item.action}
                    </span>
                    <button className="text-blue-600 hover:text-blue-800 text-xs font-semibold flex items-center">
                      ऑर्डर <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CATEGORY 2: Local Demand Gaps */}
        {insights.local_gaps?.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col gap-3">
            <div className="flex items-center gap-2 text-amber-600 border-b border-gray-100 pb-2">
              <MapPin className="w-4 h-4" />
              <h3 className="font-bold text-sm">इलाके में कमी (Gaps)</h3>
            </div>
            <div className="flex flex-col gap-3">
              {insights.local_gaps.map((item, i) => (
                <div key={i} className="flex flex-col gap-1.5 p-3 rounded-lg bg-gray-50 border border-gray-100">
                  <p className="text-gray-800 font-semibold text-xs leading-relaxed">{item.title}</p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-amber-700 font-medium text-[10px] bg-amber-50 px-2 py-0.5 rounded uppercase tracking-wide">
                      {item.action}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CATEGORY 3: Emerging */}
        {insights.emerging_products?.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col gap-3">
            <div className="flex items-center gap-2 text-purple-700 border-b border-gray-100 pb-2">
              <TrendingUp className="w-4 h-4" />
              <h3 className="font-bold text-sm">तेज़ी से बढ़ती मांग</h3>
            </div>
            <div className="flex flex-col gap-3">
              {insights.emerging_products.map((item, i) => (
                <div key={i} className="flex flex-col gap-1.5 p-3 rounded-lg bg-gray-50 border border-gray-100">
                  <p className="text-gray-800 font-semibold text-xs leading-relaxed">{item.title}</p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-purple-700 font-medium text-[10px] bg-purple-50 px-2 py-0.5 rounded uppercase tracking-wide">
                      {item.action}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CATEGORY 4: Popular Elsewhere */}
        {insights.popular_elsewhere?.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col gap-3">
            <div className="flex items-center gap-2 text-indigo-600 border-b border-gray-100 pb-2">
              <Globe className="w-4 h-4" />
              <h3 className="font-bold text-sm">अन्य इलाकों में मशहूर</h3>
            </div>
            <div className="flex flex-col gap-3">
              {insights.popular_elsewhere.map((item, i) => (
                <div key={i} className="flex flex-col gap-1.5 p-3 rounded-lg bg-gray-50 border border-gray-100">
                  <p className="text-gray-800 font-semibold text-xs leading-relaxed">{item.title}</p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-indigo-700 font-medium text-[10px] bg-indigo-50 px-2 py-0.5 rounded uppercase tracking-wide">
                      {item.action}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

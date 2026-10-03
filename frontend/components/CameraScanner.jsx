'use client';

import React, { useEffect, useState } from 'react';
import { Camera } from 'lucide-react';

export default function CameraScanner({ videoRef, canvasRef, onSnapPhoto }) {
  const [cameraActive, setCameraActive] = useState(false);

  useEffect(() => {
    async function startCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          setCameraActive(true);
        }
      } catch (err) {
        console.warn('Camera access fallback:', err);
      }
    }

    startCamera();
  }, [videoRef]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-soft-lg p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-slate-900 font-heading font-bold text-base">
          <Camera className="w-5 h-5 text-emerald-600" />
          <span>Product Snap View</span>
        </div>
        <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
          {cameraActive ? 'Camera Ready' : 'Initializing...'}
        </span>
      </div>

      <div className="relative w-full aspect-[4/3] bg-slate-900 rounded-xl overflow-hidden shadow-inner">
        <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
        <canvas ref={canvasRef} className="hidden" />

        <div className="absolute bottom-3 left-0 right-0 flex justify-center pointer-events-none">
          <span className="text-xs font-semibold text-white bg-slate-900/75 backdrop-blur-sm px-3.5 py-1.5 rounded-full border border-white/20">
            Point camera at product label or bulk item
          </span>
        </div>
      </div>
    </div>
  );
}

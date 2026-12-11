'use client';
// The live data loop for the prototype.
// Customer and shopkeeper screens share state through localStorage and talk through
// BroadcastChannel, so the loop works across tabs and inside the stage view's frames.
// In the real app this becomes Supabase Realtime so it works across phones.

import { useEffect, useState, useCallback } from 'react';
import { STOCK, SEED_REQUESTS } from './data';

const KEY = 'lastdukan-v2-state';
const CHANNEL = 'lastdukan-v2-loop';

function initialState() {
  return {
    stock: JSON.parse(JSON.stringify(STOCK)),
    requests: SEED_REQUESTS.map((r) => ({ ...r })),
    reserved: [],
    events: [],
    stats: { searches: 0, kmSaved: 0, salesRupees: 0, requests: 0, bills: 0 },
    updatedAt: Date.now(),
  };
}

export function readState() {
  if (typeof window === 'undefined') return initialState();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return initialState();
    const s = JSON.parse(raw);
    // Stock "minutes ago" grows with real time since the last save.
    const passed = Math.floor((Date.now() - (s.updatedAt || Date.now())) / 60000);
    if (passed > 0) {
      for (const shop of Object.values(s.stock)) for (const it of Object.values(shop)) it.min += passed;
      s.updatedAt = Date.now();
    }
    return s;
  } catch {
    return initialState();
  }
}

function writeState(s) {
  s.updatedAt = Date.now();
  window.localStorage.setItem(KEY, JSON.stringify(s));
}

let channel = null;
function getChannel() {
  if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return null;
  if (!channel) channel = new BroadcastChannel(CHANNEL);
  return channel;
}

// Apply a change, save it and tell every other screen.
export function emit(type, payload, mutate) {
  const s = readState();
  if (mutate) mutate(s);
  const event = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, type, payload, at: Date.now() };
  s.events = [event, ...s.events].slice(0, 40);
  writeState(s);
  const ch = getChannel();
  if (ch) ch.postMessage(event);
  window.dispatchEvent(new CustomEvent(CHANNEL, { detail: event }));
  return event;
}

export function resetDemo() {
  const s = initialState();
  writeState(s);
  const ch = getChannel();
  const event = { id: `reset-${Date.now()}`, type: 'reset', payload: {}, at: Date.now() };
  if (ch) ch.postMessage(event);
  window.dispatchEvent(new CustomEvent(CHANNEL, { detail: event }));
}

// React hook: current shared state plus a callback for each event.
export function useLoop(onEvent) {
  const [state, setState] = useState(initialState);

  useEffect(() => {
    setState(readState());
    const handle = (event) => {
      setState(readState());
      if (onEvent) onEvent(event);
    };
    const ch = getChannel();
    const onMsg = (e) => handle(e.data);
    const onLocal = (e) => handle(e.detail);
    if (ch) ch.addEventListener('message', onMsg);
    window.addEventListener(CHANNEL, onLocal);
    const tick = setInterval(() => setState(readState()), 30000);
    return () => {
      if (ch) ch.removeEventListener('message', onMsg);
      window.removeEventListener(CHANNEL, onLocal);
      clearInterval(tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refresh = useCallback(() => setState(readState()), []);
  return [state, refresh];
}

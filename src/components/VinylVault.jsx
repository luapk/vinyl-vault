import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  Camera, Upload, VinylRecord, Sparkle, X, ArrowUpRight,
  Play, Pause, Plus, Check, CaretLeft, CaretRight, CaretDown, MagnifyingGlass,
  DownloadSimple, Printer, GridNine, Stack, PencilSimple, Trash,
  Scan, Crown, SignOut, ChartBar, Users,
  ImageSquare, Mountains, CloudArrowDown, Wrench, ArrowsDownUp, ArrowsClockwise,
  MusicNotes, Waveform, Export, DeviceMobile, Rows, LockSimple, Binoculars,
} from "@phosphor-icons/react";
import { useCollection, exportCSV } from "../hooks/useCollection.js";
import { useAuth } from "../hooks/useAuth.js";
import { useTheme } from "../hooks/useTheme.js";
import { useSubscription } from "../hooks/useSubscription.js";
import AuthScreen from "./AuthScreen.jsx";
import SiteFooter from "./SiteFooter.jsx";
import AdminPanel from "./AdminPanel.jsx";
import CommunityView from "./Community.jsx";
import ChatPanel from "./ChatPanel.jsx";
import PricingScreen, { TierCarousel } from "./PricingScreen.jsx";
import WishlistView from "./Wishlist.jsx";
import { getNotificationCount, getLastSeenTs, markNotifsSeen, getUnreadMessageCount } from '../lib/social.js';
import { spaceIconFor } from '../lib/avatarIcon.js';
import { tierAllows } from '../lib/pricing.js';
import { VINYL_COLORS } from '../lib/vinylColors.js';
import { APP_NAME, SCRIPT } from '../lib/brand.js';
import { CODE_INPUT_PROPS } from '../lib/codeInput.js';
import { useFeatureTiers } from '../hooks/useFeatureTiers.js';
import { useAuthProviders } from '../hooks/useAuthProviders.js';
import { freshAccessToken } from '../lib/authToken.js';
import { countryLabel, DISCOGS_COUNTRIES } from '../lib/countryFlag.js';
import { legibleAccentRGB } from '../lib/accentContrast.js';
import { decadeCounts as tallyDecades, matchesFocus, focusLabel } from '../lib/collectionFocus.js';
import { uploadUserCover } from '../lib/coverCache.js';
import TrackRow from './TrackRow.jsx';
import EqBars from './EqBars.jsx';
import DemoReel, { ReelPill } from './DemoReel.jsx';
import LanguageSelect from './LanguageSelect.jsx';
import CrateDig from './CrateDig.jsx';
import { createPortal } from 'react-dom';
import { flyCover } from '../lib/coverFlight.js';
import { BadgeCelebration, BadgesPanel } from './Badges.jsx';
import { planAllCelebrations, loadLedger, saveLedger, allUnlockDates, measureAll, suiteLedger } from '../lib/badges.js';
import { useFileImport, ImportStatusList, ImportSummary, ImportShapeWarning } from './FileImport.jsx';
import { detectBarcode, loadBarcodeDetector } from '../lib/barcodeScanner.js';
import { safeSetItem } from '../lib/localCache.js';
import { unfiledRecords, normalizeCrateMeta, mergeCrateMeta, coverage } from '../lib/smartCrates.js';
import { supabase } from '../lib/supabase.js';
import { homeStats } from '../lib/homeStats.js';
import { t, tList, useLang, dateLocale, fmtNum } from '../lib/i18n.js';

// ----- Genre crate list (must match api/lib/vision.js GENRE_CRATES) ---------

const GENRE_CRATES = [
  'Techno', 'Detroit', 'Chicago', 'House', 'Drum & Bass', 'Jungle', 'Garage', 'Grime', 'Dubstep',
  'Breakbeat', 'Electro', 'Chuggers', 'Ambient', 'Downtempo', 'Trip Hop', 'IDM', 'Industrial',
  'EBM', 'Wave', 'Trance', 'Hardcore', 'Rave', 'Disco', 'Italo Disco', 'Cosmic', 'Space Disco',
  'Funk', 'Soul', 'R&B', 'Jazz', 'Hip Hop', 'Reggae', 'Dub', 'Latin', 'Afrobeat', 'Classical', 'Experimental',
];

const CONDITION_GRADES = ['', 'M', 'NM', 'VG+', 'VG', 'G+', 'G', 'F', 'P'];

// Vinyl colour / pressing types: src/lib/vinylColors.js, shared with the Lab's crate dig.

function VinylColorDot({ colorId, size = 14 }) {
  if (!colorId || colorId === 'black') return null;
  const def = VINYL_COLORS.find(v => v.id === colorId);
  if (!def) return null;
  return (
    <span title={def.label} style={{
      display: 'inline-block', width: size, height: size, borderRadius: '50%',
      background: def.bg,
      border: `1px solid ${def.border || 'rgba(255,255,255,0.18)'}`,
      flexShrink: 0,
    }} />
  );
}

function VinylColorSelect({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  const current = VINYL_COLORS.find(v => v.id === (value || 'black')) || VINYL_COLORS[0];

  // Close popover on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  return (
    <div ref={ref} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{ color: `rgba(var(--fg),${isLight ? 0.52 : 0.38})`, display: 'flex' }}>
        <VinylRecord size={16} />
      </span>
      <button onClick={() => setOpen(v => !v)} style={{
        display: 'flex', alignItems: 'center', gap: 5,
        background: 'rgba(var(--fg),0.04)', border: '1px solid rgba(var(--fg),0.10)',
        borderRadius: 20, padding: '3px 8px', cursor: 'pointer', outline: 'none',
      }}>
        <span style={{
          width: 12, height: 12, borderRadius: '50%', flexShrink: 0,
          background: current.bg,
          boxShadow: `inset 0 0 0 1px ${current.border || 'rgba(255,255,255,0.18)'}`,
        }} />
        <span style={{ fontSize: 16, fontFamily: 'monospace', color: `rgba(var(--fg),0.45)` }}>
          {t(`vinyl.${current.id}`)}
        </span>
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 6px)', left: 0, zIndex: 200,
          background: 'var(--bg-hex)', border: '1px solid rgba(var(--fg),0.12)',
          borderRadius: 12, padding: 8,
          boxShadow: '0 8px 28px rgba(0,0,0,0.35)',
          display: 'flex', flexWrap: 'wrap', gap: 5, width: 162,
        }}>
          {VINYL_COLORS.map(({ id, label, bg, border }) => (
            <button key={id} title={t(`vinyl.${id}`)} onClick={() => { onChange(id); setOpen(false); }}
              style={{
                width: 22, height: 22, borderRadius: '50%', border: 'none', padding: 0, cursor: 'pointer', flexShrink: 0,
                background: bg,
                outline: (value || 'black') === id ? '2px solid rgba(120,220,140,0.85)' : '2px solid transparent',
                outlineOffset: 2,
                boxShadow: `inset 0 0 0 1px ${border || 'rgba(255,255,255,0.18)'}`,
                transition: 'outline 0.1s',
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function conditionColor(grade) {
  if (!grade) return null;
  if (grade === 'M' || grade === 'NM') return '120,210,130';
  if (grade === 'VG+' || grade === 'VG') return '220,170,60';
  return '220,90,90';
}

function normalizeKey(artist, title) {
  return `${artist}${title}`.toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Rank crate names by how well they fit a release so the scan result suggests
// only the few most relevant crates rather than every crate the user owns.
// Scores by word overlap with the release genres and AI crate-name
// suggestions, with bonuses for exact genre/suggestion and decade matches.
function rankCratesForRelease(crateNames, release, limit = 3) {
  const unique = [...new Set((crateNames || []).filter(Boolean))];
  if (unique.length <= limit) return unique;

  const tokenize = (s) => (s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);

  const weights = new Map();
  const bump = (tokens, w) => tokens.forEach((tk) => weights.set(tk, (weights.get(tk) || 0) + w));
  bump((release.genres || []).flatMap(tokenize), 3);
  bump((release.suggestedBoxes || []).flatMap(tokenize), 2);
  bump(tokenize(release.artist), 1);

  // Decade tokens: 1994 -> "1990s" and "90s"
  const year = parseInt(release.year, 10);
  if (!Number.isNaN(year)) {
    const dec = Math.floor(year / 10) * 10;
    bump([`${dec}s`, `${String(dec).slice(2)}s`], 2);
  }

  const genreSet = new Set((release.genres || []).map((g) => g.toLowerCase().trim()));
  const boxSet = new Set((release.suggestedBoxes || []).map((b) => b.toLowerCase().trim()));

  return unique
    .map((name, i) => {
      const lname = name.toLowerCase().trim();
      let score = tokenize(name).reduce((sum, tk) => sum + (weights.get(tk) || 0), 0);
      if (boxSet.has(lname)) score += 6;   // AI named this exact crate for this release
      if (genreSet.has(lname)) score += 5;
      return { name, score, i };
    })
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .map((s) => s.name);
}

// ----- Helpers ---------------------------------------------------------------

const resizeImage = (file, maxDim = 1500, quality = 0.85) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) { height = Math.round((height * maxDim) / width); width = maxDim; }
          else { width = Math.round((width * maxDim) / height); height = maxDim; }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width; canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        canvas.width = 0; canvas.height = 0;
        resolve(dataUrl);
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

// A status code is not something to show a person. 503 in particular is the
// common one here: it means the auth check could not be completed, the client
// has already retried it, and the right advice is to wait rather than to sign
// out.
function describeScanFailure(status) {
  if (status === 503) return t('err.verifyBusy');
  if (status === 504 || status === 408) return t('err.slow');
  if (status >= 500) return t('err.release5xx');
  return t('err.releaseCode', { status });
}

const GREY = { r: 200, g: 200, b: 200 };

const extractDominantColor = (imageSrc) =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    // Never leave this promise pending. A cover that neither loads nor errors
    // (a stalled CDN) used to hang every caller that awaited it.
    const timer = setTimeout(() => resolve(GREY), 6000);
    const settle = (colour) => { clearTimeout(timer); resolve(colour); };
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        const size = 60;
        canvas.width = size; canvas.height = size;
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;
        let r = 0, g = 0, b = 0, total = 0;
        for (let i = 0; i < data.length; i += 4) {
          const pr = data[i], pg = data[i + 1], pb = data[i + 2];
          const brightness = (pr + pg + pb) / 3;
          if (brightness < 20 || brightness > 240) continue;
          const max = Math.max(pr, pg, pb), min = Math.min(pr, pg, pb);
          const sat = max === 0 ? 0 : (max - min) / max;
          const weight = sat * sat + 0.08;
          r += pr * weight; g += pg * weight; b += pb * weight; total += weight;
        }
        if (total > 0) { r = Math.round(r / total); g = Math.round(g / total); b = Math.round(b / total); }
        else { r = GREY.r; g = GREY.g; b = GREY.b; }
        settle({ r, g, b });
      } catch {
        // Tainted canvas (SecurityError). The accent is decoration; the record
        // is not. Fall back to grey rather than take the caller down with it.
        settle(GREY);
      }
    };
    img.onerror = () => settle(GREY);
    img.src = imageSrc;
  });

const resizeAvatar = (file, size = 160) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext("2d");
        const { width, height } = img;
        const minDim = Math.min(width, height);
        const sx = (width - minDim) / 2;
        const sy = (height - minDim) / 2;
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

const downloadCSV = (collection) => {
  const csv = exportCSV(collection);
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `vinyl-vault-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
};

// Glass style helpers
const glass = (extra = {}) => ({
  background: "linear-gradient(135deg, rgba(var(--fg),0.07) 0%, rgba(var(--fg),0.02) 100%)",
  backdropFilter: "blur(48px) saturate(200%)",
  WebkitBackdropFilter: "blur(48px) saturate(200%)",
  border: "1px solid rgba(var(--fg),0.10)",
  boxShadow: "inset 0 1px 0 rgba(var(--fg),0.08), 0 24px 60px -20px rgba(0,0,0,0.5)",
  ...extra,
});

const glassSubtle = (extra = {}) => ({
  background: "rgba(var(--fg),0.03)",
  backdropFilter: "blur(20px)",
  WebkitBackdropFilter: "blur(20px)",
  border: "1px solid rgba(var(--fg),0.07)",
  ...extra,
});

// Synthesise a soft confirmation chime using Web Audio API.
// Three cycling styles so the user can compare feels on first few saves.
function playSaveChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    const tone = (freq, start, dur, peak = 0.22) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.start(start);
      osc.stop(start + dur + 0.05);
    };

    const now = ctx.currentTime;
    tone(880, now, 0.80, 0.16);
    tone(1760, now, 0.40, 0.05);
    setTimeout(() => ctx.close().catch(() => {}), 1400);
  } catch {}
}

// Module-level cache so reopening a record doesn't re-fetch + re-analyse
const bpmCache = new Map();

// ----- Shared camera stream --------------------------------------------------
// One MediaStream reused across camera opens within a session. Calling
// getUserMedia fresh on every open re-triggers the OS permission prompt on iOS
// Safari (the per-tab grant is dropped once tracks are stopped). Keeping a single
// live stream and reusing it means the prompt fires once per session at most.
// The stream is released when leaving the scan flow, on tab-hide, and on unload.
let _sharedCamStream = null;

function streamIsLive(s) {
  return !!s && s.getVideoTracks().some(tk => tk.readyState === 'live');
}

// Ask for the highest practical sensor resolution. In a portrait viewport the
// preview is object-cover, so only a narrow slice of a landscape frame is ever
// on screen; the pixels behind the guide box are what limit barcode and
// catalogue-number legibility. These are `ideal` constraints, so a device that
// cannot deliver simply returns the closest it has.
async function acquireCameraStream() {
  if (streamIsLive(_sharedCamStream)) return _sharedCamStream;
  _sharedCamStream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } },
    audio: false,
  });
  return _sharedCamStream;
}

function releaseCameraStream() {
  _sharedCamStream?.getTracks().forEach(tk => tk.stop());
  _sharedCamStream = null;
}

// Typical tempo band + perceptual centre per broad genre. `center` drives an
// octave-symmetric tempo prior during lag selection (so a 174 BPM D&B track
// is not read as its half-time 87); [lo,hi] is a final safety clamp.
// Genres are normalised (punctuation -> spaces) first so "Drum & Bass",
// "Drum n Bass", and "D&B" all match -- the old regex missed every one of
// these, which is why D&B kept resolving to half tempo.
function tempoProfile(genres) {
  const g = (genres || []).join(' ').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  const has = (re) => re.test(g);
  if (has(/\bdnb\b|\bd b\b|drum ?n ?bass|drum and bass|jungle|neurofunk|techstep|darkstep|jump up|liquid funk|ragga|halftime/))
    return { lo: 150, hi: 190, center: 174 };
  if (has(/hardcore|gabber|speedcore|breakcore/))
    return { lo: 155, hi: 210, center: 180 };
  if (has(/dubstep|grime|\b2 ?step\b|uk garage|speed garage/))
    return { lo: 128, hi: 150, center: 140 };
  if (has(/hip ?hop|\brap\b|\btrap\b|boom bap|g funk/))
    return { lo: 70, hi: 110, center: 90 };
  if (has(/reggae|\bdub\b|dancehall|\bska\b|dub techno/))
    return { lo: 60, hi: 100, center: 75 };
  if (has(/ambient|drone|downtempo|trip ?hop|\bidm\b/))
    return { lo: 60, hi: 110, center: 85 };
  if (has(/house|techno|electro|disco|garage|breakbeat|\bbreaks\b|nu skool|acid/))
    return { lo: 110, hi: 140, center: 126 };
  return { lo: 70, hi: 180, center: 120 };
}

// Octave-symmetric weight: bpm and its double are equally far from centre in
// log space, so an octave error is penalised hard (~0.004 at 2x), while
// nearby tempi stay near 1. sigma ~ a third of an octave.
function tempoPrior(bpm, center) {
  const x = Math.log2(bpm / center) / 0.30;
  return Math.exp(-0.5 * x * x);
}

async function detectBPM(previewUrl, genres) {
  if (bpmCache.has(previewUrl)) return bpmCache.get(previewUrl);
  try {
    let arrayBuf;
    try {
      const resp = await fetch(previewUrl, { mode: 'cors' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      arrayBuf = await resp.arrayBuffer();
    } catch {
      // CORS or network block: route through server-side proxy
      const proxyResp = await fetch(
        `/api/audio-proxy?url=${encodeURIComponent(previewUrl)}`
      );
      // Remember the failure. Returning without caching meant a preview URL
      // that no longer resolves was re-fetched every time this ran: the
      // Tracks view's triedRef only guards one mount, so navigating back and
      // forth replayed the whole dead batch. That is what put 37 failing
      // requests through /api/audio-proxy in two seconds from one client.
      if (!proxyResp.ok) { bpmCache.set(previewUrl, null); return null; }
      arrayBuf = await proxyResp.arrayBuffer();
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    // Decode into a buffer, then close the live context immediately
    const tempCtx = new AudioCtx();
    let buffer;
    try { buffer = await tempCtx.decodeAudioData(arrayBuf); }
    finally { await tempCtx.close(); }

    const sr = buffer.sampleRate;
    const dur = buffer.duration;

    // Band-pass 50 Hz - 2 kHz (highpass -> lowpass). The old sub-only 150 Hz
    // low-pass threw away the snare/breakbeat transients that carry the pulse
    // in drum & bass and jungle, leaving a half-time kick pattern that read as
    // 87 instead of 174. This band keeps the kick fundamental AND the snare
    // body while dropping rumble and hiss.
    const offCtx = new OfflineAudioContext(1, Math.floor(sr * dur), sr);
    const src = offCtx.createBufferSource();
    src.buffer = buffer;
    const hp = offCtx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 50;
    hp.Q.value = 0.7;
    const lp = offCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2000;
    lp.Q.value = 0.7;
    src.connect(hp);
    hp.connect(lp);
    lp.connect(offCtx.destination);
    src.start(0);
    const filtered = await offCtx.startRendering();
    const raw = filtered.getChannelData(0);

    // RMS energy in 10 ms windows
    const win = Math.floor(sr * 0.01);
    const numFrames = Math.floor(raw.length / win);
    const energy = new Float32Array(numFrames);
    for (let i = 0; i < numFrames; i++) {
      let s = 0;
      const base = i * win;
      for (let j = 0; j < win; j++) s += raw[base + j] ** 2;
      energy[i] = Math.sqrt(s / win);
    }

    // Smooth over 50 ms
    const smW = 5;
    const smoothed = Float32Array.from(energy, (_, i) => {
      const lo = Math.max(0, i - smW), hi = Math.min(numFrames - 1, i + smW);
      let s = 0;
      for (let k = lo; k <= hi; k++) s += energy[k];
      return s / (hi - lo + 1);
    });

    // Onset-strength envelope: a half-wave rectified first difference emphasises
    // beat attacks. Autocorrelating this is far more reliable than counting
    // peaks, which fails on anything but a clean four-on-the-floor kick.
    const fps = 100; // 10 ms frames
    const onset = new Float32Array(numFrames);
    for (let i = 1; i < numFrames; i++) {
      const d = smoothed[i] - smoothed[i - 1];
      onset[i] = d > 0 ? d : 0;
    }
    const oMean = onset.reduce((a, b) => a + b, 0) / (onset.length || 1);
    if (oMean <= 0) { bpmCache.set(previewUrl, null); return null; }
    for (let i = 0; i < onset.length; i++) onset[i] -= oMean; // remove DC bias

    // Autocorrelate across a wide tempo band (60-200 BPM) and take the strongest lag.
    const minLag = Math.floor((60 * fps) / 200); // 30 frames
    const maxLag = Math.ceil((60 * fps) / 60);   // 100 frames
    if (onset.length < maxLag * 2) { bpmCache.set(previewUrl, null); return null; }

    const ac = new Float32Array(maxLag + 1);
    for (let lag = minLag; lag <= maxLag; lag++) {
      let sum = 0;
      for (let i = lag; i < onset.length; i++) sum += onset[i] * onset[i - lag];
      ac[lag] = sum / (onset.length - lag);
    }

    // Reward harmonic support: a true beat period also correlates at 2x and 3x
    // its lag, which biases away from picking a random sub-multiple.
    const scoreAt = (lag) => {
      if (lag < minLag || lag > maxLag) return -Infinity;
      let score = ac[lag];
      if (lag * 2 <= maxLag) score += 0.5 * ac[lag * 2];
      if (lag * 3 <= maxLag) score += 0.25 * ac[lag * 3];
      return score;
    };

    // Weight each candidate lag by the genre tempo prior, so the octave that
    // matches the genre's typical tempo wins at selection time rather than
    // being fixed up afterwards. This is what stops a 174 D&B track locking
    // onto its half-time 87.
    const { lo: bpmLo, hi: bpmHi, center } = tempoProfile(genres);
    let bestLag = minLag, bestScore = -Infinity;
    for (let lag = minLag; lag <= maxLag; lag++) {
      const score = scoreAt(lag) * tempoPrior((60 * fps) / lag, center);
      if (score > bestScore) { bestScore = score; bestLag = lag; }
    }

    if (scoreAt(bestLag) <= 0) { bpmCache.set(previewUrl, null); return null; }

    let bpm = (60 * fps) / bestLag;
    while (bpm < bpmLo) bpm *= 2;
    while (bpm > bpmHi) bpm /= 2;

    // Octave ambiguity: when the half/double-tempo lag scores nearly as well
    // as the winner (on raw autocorrelation) AND the competing octave still
    // fits the genre window, send it to the arbiter rather than persist a
    // coin flip. Compared on raw scores so genuine ambiguity still surfaces
    // even after the prior has picked a primary.
    const rawBest = scoreAt(bestLag);
    const competitor = Math.max(scoreAt(bestLag * 2), scoreAt(Math.round(bestLag / 2)));
    let alt = null;
    if (competitor >= 0.7 * rawBest) {
      if (bpm * 2 <= bpmHi) alt = Math.round(bpm * 2);
      else if (bpm / 2 >= bpmLo) alt = Math.round(bpm / 2);
    }
    bpm = Math.round(bpm);
    if (alt === bpm) alt = null;

    const result = { bpm, alt };
    bpmCache.set(previewUrl, result);
    return result;
  } catch (e) {
    console.log('[bpm]', e.message);
    // Cached for the same reason: an undecodable or unreachable preview is
    // not going to become decodable on the next render. Every other failure
    // path in here already caches its null; these two were the omissions.
    bpmCache.set(previewUrl, null);
    return null;
  }
}

// Resolve octave-ambiguous waveform readings: one batched call, Claude picks
// between the two candidates from artist/genre/era. Returns choices aligned
// with items, or null on failure.
async function arbitrateOctaves(items, token) {
  if (!items.length || !token) return null;
  try {
    const res = await fetch('/api/bpm-arbiter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        tracks: items.map(it => ({
          artist: it.artist, title: it.title, genres: it.genres, year: it.year, options: it.options,
        })),
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data.choices) ? data.choices : null;
  } catch {
    return null;
  }
}

// Fire-and-forget: feed resolved waveform BPMs into the shared community cache
// so other users' scans of the same tracks get them instantly.
function reportBpmsToCache(items, token) {
  if (!items.length || !token) return;
  fetch('/api/bpm-report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ tracks: items }),
  }).catch(() => {});
}

// ----- Main Component --------------------------------------------------------

// ----- Greeting helper -------------------------------------------------------

function getGreeting(name) {
  // Greetings: six words max, including the name. Dry, laconic, a little
  // sarcastic, ultimately pointing at the dig. The idle view bolds the clause
  // before the first period and dims the rest, so a short two-beat lands well.
  // The pools live in the language files (greet.*); the translations are
  // shorter pools written for the language, not line-by-line copies.
  const hour = new Date().getHours();
  const slot = hour >= 3 && hour < 5 ? 'small' : hour >= 5 && hour < 8 ? 'dawn'
    : hour >= 8 && hour < 12 ? 'morning' : hour >= 12 && hour < 14 ? 'noon'
    : hour >= 14 && hour < 17 ? 'afternoon' : hour >= 17 && hour < 21 ? 'evening' : 'night';
  const pool = tList(`greet.${slot}`);
  const line = pool[Math.floor(Math.random() * pool.length)] || '{name}';
  return line.replace(/\{name\}/g, name);
}


export default function VinylVault() {
  // The whole tree re-renders in a new language from here (nothing below is
  // memoised), so a switch in the account panel takes effect in place.
  const lang = useLang();
  const { isDark, toggleTheme } = useTheme();
  const { user, profile, loading: authLoading, isAdmin, accessToken, signIn, signUp, signOut, signInWithGoogle, isSupabaseEnabled, updateDisplayName, updateProfile, updateAvatar, updatePreferences, refreshProfile } = useAuth();
  const { tier, isPaid, isActive, startCheckout, openPortal } = useSubscription(user, profile);
  // Which tier each feature needs, as the database currently says. The shipped
  // map is the default and an override moves one feature; the version bumps
  // when a load lands so the memo below recomputes.
  const { featureTierVersion, reloadFeatureTiers } = useFeatureTiers();
  // Which sign-in providers the project has switched on. A button that leads
  // to Supabase's "provider is not enabled" JSON page is worse than no button.
  const authProviders = useAuthProviders();
  // Every gate in this file goes through the shared tier map, so what the
  // pricing screen sells and what the app enforces cannot drift apart.
  // featureTierVersion is not read in the body. It is in the dependency list
  // because it is the signal that the shared map behind tierAllows changed.
  const can = useCallback((feature) => tierAllows(feature, tier, isActive),
    [tier, isActive, featureTierVersion]);

  // Splash stays up for one full loop of the chosen WebP clip (its duration),
  // and for as long as auth is genuinely still loading. WebP <img> has no
  // "ended" event, so a per-clip timer stands in; +400ms covers decode/start.
  const [splashHold, setSplashHold] = useState(isSupabaseEnabled);
  useEffect(() => {
    const tk = setTimeout(() => setSplashHold(false), (splashClip.dur || 6) * 1000 + 400);
    return () => clearTimeout(tk);
  }, []);

  const [appView, setAppView] = useState("scan"); // scan | collection | batch | about | admin
  const [phase, setPhase] = useState("idle");
  const [status, setStatus] = useState("");
  const [release, setRelease] = useState(null);
  const [imageUrl, setImageUrl] = useState(null);
  const [accent, setAccent] = useState({ r: 200, g: 200, b: 200 });
  const [errorMsg, setErrorMsg] = useState("");
  const [candidates, setCandidates] = useState([]);
  // The list of pressings the user last chose from, and which screen showed
  // it. Picking the wrong pressing is easy, and the list has already been
  // fetched: going back to it should cost nothing and no Discogs quota.
  const [priorSearch, setPriorSearch] = useState(null);
  const [visionData, setVisionData] = useState(null);
  const [pendingCrates, setPendingCrates] = useState([]);
  const [savedId, setSavedId] = useState(null);
  const [saveAnim, setSaveAnim] = useState(null);
  const [batchQueue, setBatchQueue] = useState([]);
  const [batchProcessing, setBatchProcessing] = useState(false);
  // Always-fresh ref so async callbacks never read stale queue state
  const batchQueueRef = useRef([]);
  // Aborts the in-flight single scan when the user cancels mid-search
  const scanAbortRef = useRef(null);

  // Release the shared camera stream when the user leaves the scan flow or the
  // page unloads. The stream is kept alive across camera opens within the scan
  // flow (so repeated scans don't re-prompt), so this is where it's stopped.
  // Note: deliberately NOT released on tab-hide -- iOS backgrounds the tab while
  // the permission sheet is up, and killing the stream there would break the grant.
  useEffect(() => {
    if (appView !== 'scan') releaseCameraStream();
  }, [appView]);
  useEffect(() => {
    window.addEventListener('pagehide', releaseCameraStream);
    return () => {
      window.removeEventListener('pagehide', releaseCameraStream);
      releaseCameraStream();
    };
  }, []);

  const displayName = user?.user_metadata?.display_name || profile?.display_name || user?.email?.split('@')[0] || t('greet.there');
  // Regenerate greeting when the display name or the language changes
  const greetingRef = useRef({ name: null, lang: null, text: null });
  if (user && (greetingRef.current.name !== displayName || greetingRef.current.lang !== lang)) {
    greetingRef.current = { name: displayName, lang, text: getGreeting(displayName) };
  }
  const greeting = user ? greetingRef.current.text : null;
  // A signed-out visitor's first screen is the promo reel, then the tiers.
  // Once this device has seen the reel (watched or skipped), a signed-out
  // visit goes straight to sign-in: they have met the product already.
  // Device-wide rather than per user, because nobody is signed in yet.
  const [reelSeen, setReelSeen] = useState(() => {
    try { return !!localStorage.getItem('vv_reel_seen'); } catch { return false; }
  });
  // Owned here rather than inside the scan view: tapping NEW SCAN must open
  // the camera whether that view is already mounted or not, and closing the
  // camera should leave the user on the scan screen.
  const [cameraOpen, setCameraOpen] = useState(false);
  // Pricing screen: follows the reel on a first visit, skipped on return
  // visits. Dismissed in-session only.
  const [pricingSeen, setPricingSeen] = useState(() => reelSeen);
  const [authInitialMode, setAuthInitialMode] = useState(() => (reelSeen ? 'signin' : 'signup'));
  const [showAccount, setShowAccount] = useState(false);
  const [showPricingModal, setShowPricingModal] = useState(false);
  const [checkoutSuccess, setCheckoutSuccess] = useState(() => new URLSearchParams(window.location.search).get('checkout') === 'success');
  // Smart crate suggestions, as {name, description}. The description is what a
  // later "sort unfiled" run needs to file accurately into a crate it did not
  // create, so it is kept rather than thrown away. Falls back to the older
  // names-only key so anyone who has already sorted keeps their list.
  const [smartCrateMeta, setSmartCrateMeta] = useState(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('vv_smart_crate_meta') || 'null');
      if (Array.isArray(stored)) return normalizeCrateMeta(stored);
      return normalizeCrateMeta(JSON.parse(localStorage.getItem('vv_smart_crate_names') || '[]'));
    } catch { return []; }
  });
  const smartCrateNames = useMemo(() => smartCrateMeta.map(c => c.name), [smartCrateMeta]);
  // A run's results land here. A full run replaces the list; an unfiled run
  // adds to it, so the crates it filed into do not drop off the suggestions.
  const applySmartCrates = useCallback((incoming, mode) => {
    setSmartCrateMeta(prev => mergeCrateMeta(prev, incoming, mode));
  }, []);
  // Persisted outside the updater. A storage write inside a React state updater
  // once took the whole app down; updaters stay pure here.
  useEffect(() => {
    safeSetItem(localStorage, 'vv_smart_crate_meta', JSON.stringify(smartCrateMeta));
    safeSetItem(localStorage, 'vv_smart_crate_names', JSON.stringify(smartCrateMeta.map(c => c.name)));
  }, [smartCrateMeta]);
  // Community routing: which public profile is open (null = community home).
  // Mirrored to the URL (?u=username) via History API for shareable links.
  const [profileUsername, setProfileUsername] = useState(null);

  // An inbound ?u= link, captured during render before any effect can strip it
  // (same trick as checkoutSuccess above).
  //
  // A standalone PWA launch is deliberately excluded. The param used to stick
  // to the URL forever, so anyone who opened a shared profile link and then
  // installed the app got a launcher that reopened that stranger's profile on
  // every cold start. A launch URL is not somebody clicking a link.
  const [pendingProfileLink, setPendingProfileLink] = useState(() => {
    const u = new URLSearchParams(window.location.search).get('u');
    if (!u) return null;
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches
      || window.navigator.standalone === true;
    return standalone ? null : u;
  });
  const [notifCount, setNotifCount] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatRecipient, setChatRecipient] = useState(null); // profile object
  const [msgUnread, setMsgUnread] = useState(0);
  const [onlineUsers, setOnlineUsers] = useState(() => new Set());

  // When returning from Stripe Checkout, re-fetch the profile after a short
  // delay so the webhook has time to update Supabase, then clear the URL param.
  useEffect(() => {
    if (!checkoutSuccess || !user?.id) return;
    window.history.replaceState({}, '', window.location.pathname);
    const timer = setTimeout(() => {
      refreshProfile();
      setCheckoutSuccess(false);
    }, 3000);
    return () => clearTimeout(timer);
  }, [checkoutSuccess, user?.id, refreshProfile]);

  // Which profile is open lives in history STATE, never in the address bar.
  //
  // It used to be pushed as ?u=, which made the browser's own restore
  // behaviour a bug: tap a profile, switch away from the app, and the tab the
  // phone restores hours later is still that profile's URL, so the app reopens
  // on a stranger's profile. Stripping the param on leaving the community view
  // did not help, because the case that hurts is closing the app WHILE the
  // profile is open. History state gives back/forward everything it needs
  // without leaving a trace anything can restore from. Sharing is unaffected:
  // the share button builds its link from the origin, not the address bar.
  const openProfile = useCallback((username) => {
    if (!username) return;
    setProfileUsername(username);
    setAppView('community');
    if (window.history.state?.u !== username) {
      window.history.pushState({ ...window.history.state, u: username }, '', window.location.pathname);
    }
  }, []);

  const openCommunityHome = useCallback(() => {
    setProfileUsername(null);
    setAppView('community');
    if (window.history.state?.u) {
      window.history.pushState({ ...window.history.state, u: null }, '', window.location.pathname);
    }
  }, []);

  // Open an inbound profile link, once, when we know enough to judge it.
  // Waits for the signed-in user's own profile so that a link to yourself can
  // be ignored: landing on your own public profile is never what you wanted.
  // A signed-out visitor (the usual recipient of a shared link) resolves
  // immediately, since there is no own-username to compare against.
  useEffect(() => {
    if (!pendingProfileLink || authLoading) return;
    if (user && !profile) return;
    const own = (profile?.username || '').toLowerCase();
    if (!own || own !== pendingProfileLink.toLowerCase()) {
      setProfileUsername(pendingProfileLink);
      setAppView('community');
    }
    setPendingProfileLink(null);
  }, [pendingProfileLink, authLoading, user, profile]);

  // ?u= is only meaningful while a profile is open, so leaving the community
  // view drops it. Without this the param outlived the visit: browse one
  // profile, carry on scanning, and a reload hours later booted you back into
  // that profile instead of where you actually were.
  useEffect(() => {
    if (appView === 'community') return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has('u')) return;
    params.delete('u');
    const qs = params.toString();
    window.history.replaceState({}, '', qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  }, [appView]);

  // Browser back/forward: re-sync the open profile from history state (the
  // address bar no longer carries it). An inbound ?u= link is still honoured
  // here for the entry that created it, before the param is stripped.
  useEffect(() => {
    const onPop = (e) => {
      const u = e.state?.u || new URLSearchParams(window.location.search).get('u');
      if (u) { setProfileUsername(u); setAppView('community'); }
      else { setProfileUsername(null); }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Notification badge: fetch count on login, reset when community tab is opened.
  useEffect(() => {
    if (!user?.id || !isSupabaseEnabled) { setNotifCount(0); return; }
    getNotificationCount(user.id, getLastSeenTs()).then(setNotifCount).catch(() => {});
  }, [user?.id, isSupabaseEnabled]);

  // Unread message badge
  useEffect(() => {
    if (!user?.id || !isSupabaseEnabled) { setMsgUnread(0); return; }
    getUnreadMessageCount(user.id).then(setMsgUnread).catch(() => {});
  }, [user?.id, isSupabaseEnabled]);

  // Realtime presence: track who is currently online.
  useEffect(() => {
    if (!user?.id || !isSupabaseEnabled) { setOnlineUsers(new Set()); return; }
    let channel;
    (async () => {
      const { supabase } = await import('../lib/supabase.js');
      channel = supabase.channel('online', { config: { presence: { key: user.id } } });
      channel.on('presence', { event: 'sync' }, () => {
        const ids = new Set(Object.keys(channel.presenceState()));
        setOnlineUsers(ids);
      });
      await channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') await channel.track({ t: Date.now() });
      });
    })();
    return () => { channel?.unsubscribe(); setOnlineUsers(new Set()); };
  }, [user?.id, isSupabaseEnabled]);

  useEffect(() => {
    if (appView === 'community' && user?.id) {
      setNotifCount(0);
      markNotifsSeen();
    }
  }, [appView, user?.id]);

  const [labelSelectMode, setLabelSelectMode] = useState(false);
  const [selectedForLabels, setSelectedForLabels] = useState(new Set());
  const [showBatchLabelModal, setShowBatchLabelModal] = useState(false);
  const enterLabelMode = useCallback(() => { setLabelSelectMode(true); setSelectedForLabels(new Set()); }, []);
  const exitLabelMode = useCallback(() => { setLabelSelectMode(false); setSelectedForLabels(new Set()); }, []);
  const toggleLabelSelect = useCallback((id) => {
    setSelectedForLabels(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const userId = user?.id ?? null;
  const { collection, syncedIds, addRecord, removeRecord, updateRecord, renameCrate, deleteCrate, addRecordsBulk, reloadFromCloud } = useCollection(userId);

  // ----- Milestone badges ----------------------------------------------------
  // Watched off the collection rather than hooked into each save, so every
  // route in counts the same: single scan, batch, Discogs import, file import.
  // Four suites (records, decades, range, passport), at most one card each,
  // queued so they arrive one after another rather than stacked.
  const [badgeQueue, setBadgeQueue] = useState([]);
  const pendingBadge = badgeQueue[0] || null;
  const [showBadges, setShowBadges] = useState(false);
  const [ledger, setLedger] = useState({ celebrated: [], unlockedAt: {}, suites: {} });
  // Ledger mirror, so the evaluator never reads a stale closure.
  const ledgerRef = useRef(ledger);
  const badgeUserRef = useRef(null);

  useEffect(() => {
    if (!userId) {
      badgeUserRef.current = null;
      ledgerRef.current = { celebrated: [], unlockedAt: {}, suites: {} };
      setLedger(ledgerRef.current);
      setBadgeQueue([]);
      setShowBadges(false);
      return;
    }
    if (badgeUserRef.current === userId) return;
    badgeUserRef.current = userId;
    ledgerRef.current = loadLedger(userId);
    setLedger(ledgerRef.current);
  }, [userId]);

  // Every suite's value, and a string of them so the evaluator re-runs when any
  // one moves (a genre backfill landing changes Range without changing size).
  const badgeValues = useMemo(() => measureAll(collection), [collection]);
  const badgeKey = `${badgeValues.records}|${badgeValues.decades}|${badgeValues.range}|${badgeValues.passport}`;
  useEffect(() => {
    if (!userId || badgeUserRef.current !== userId || !badgeValues.records) return;
    // Settle first. The cached collection renders before the cloud load lands,
    // so evaluating on the first frame would fire a card for 50 and then
    // another for 500 a second later.
    const tk = setTimeout(() => {
      const { badges, ledger: updated, changed } = planAllCelebrations(badgeValues, ledgerRef.current);
      if (changed) {
        ledgerRef.current = updated;
        setLedger(updated);
        saveLedger(userId, updated);
      }
      if (badges.length) {
        // A suite already waiting in the queue is replaced by its newer, higher
        // card rather than shown twice.
        setBadgeQueue(q => [...q.filter(b => !badges.some(n => n.suite.id === b.suite.id)), ...badges]);
      }
    }, 1500);
    return () => clearTimeout(tk);
  }, [badgeKey, userId]);

  // Dates come from the collection (the day the tally first reached each
  // tier), with the ledger as fallback.
  const badgeDates = useMemo(
    () => allUnlockDates(collection, ledger),
    [collection, ledger]
  );

  const updateReleaseBpm = useCallback((trackIdx, bpm) => {
    setRelease(prev => {
      if (!prev) return prev;
      const tracklist = prev.tracklist.map((tk, i) => i === trackIdx ? { ...tk, bpm } : tk);
      return { ...prev, tracklist };
    });
  }, []);

  const toggleReleaseHot = useCallback((trackIdx) => {
    setRelease(prev => {
      if (!prev) return prev;
      const tracklist = prev.tracklist.map((tk, i) => i === trackIdx ? { ...tk, hot: !tk.hot } : tk);
      return { ...prev, tracklist };
    });
  }, []);

  // Gate: a first-time visitor sees the reel, then pricing, then auth; a
  // returning one goes straight to sign-in.
  // Splash shows while auth resolves, with a minimum hold so the mascot
  // animation reads even when the session restores instantly. The reel waits
  // for that answer, so somebody already signed in is never shown it.
  if (isSupabaseEnabled && (authLoading || splashHold)) {
    return <SplashScreen />;
  }
  if (isSupabaseEnabled && !authLoading && !user) {
    if (!reelSeen) {
      return <DemoReel mode="intro" onDone={() => { safeSetItem(localStorage, 'vv_reel_seen', '1'); setReelSeen(true); }} />;
    }
    if (!pricingSeen) {
      return (
        <PricingScreen
          onGetStarted={() => { setAuthInitialMode('signup'); setPricingSeen(true); }}
          onSignIn={() => { setAuthInitialMode('signin'); setPricingSeen(true); }}
        />
      );
    }
    // Google is offered only when the project actually has it enabled. Until
    // the answer lands it is offered, so a slow check never costs a Google
    // user their way in; only a definitive "off" takes the button away.
    return <AuthScreen onSignIn={signIn} onSignUp={signUp}
      onGoogle={authProviders.google === false ? undefined : signInWithGoogle}
      loading={authLoading} initialMode={authInitialMode} />;
  }

  // POST to /api/scan with a guaranteed-fresh access token. If the token is
  // rejected (401 -- expired while the app sat idle), force one refresh and
  // retry, so a stale cached token doesn't surface as "Couldn't read that one".
  // Plain function (not useCallback): it lives below the early gate returns, so
  // it must not be a hook.
  const scanFetch = async (body, signal) => {
    const send = (tok) => fetch("/api/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${tok}` },
      body: JSON.stringify(body),
      signal,
    });
    const token = await freshAccessToken(accessToken);
    let response = await send(token);
    if (response.status === 401) {
      try {
        const { data } = await Promise.race([
          supabase.auth.refreshSession(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('refresh timeout')), 8000)),
        ]);
        const refreshed = data?.session?.access_token;
        if (refreshed && refreshed !== token) response = await send(refreshed);
      } catch { /* fall through with the original 401 */ }
    }
    // 503 means the auth service could not answer, not that the session is
    // dead. Back off and try again rather than troubling the user. The delays
    // used to be 600ms and 1.2s, which put all three attempts inside the same
    // wobble: production logs showed bursts of exactly three 503s, one user
    // action each, several times an hour. Jitter keeps a roomful of scanners
    // from retrying in lockstep. Three requests at up to 12.4s of server-side
    // verification each, plus the waits, stays inside pickCandidate's 50s
    // ceiling -- otherwise the abort fires mid-retry and reports the wrong
    // reason.
    const backoffs = [1000, 2500];
    for (let attempt = 0; attempt < backoffs.length && response.status === 503; attempt++) {
      await new Promise(r => setTimeout(r, backoffs[attempt] + Math.random() * 400));
      response = await send(await freshAccessToken(accessToken));
    }
    return response;
  };

  // Sends a pre-loaded data URL to /api/scan and returns the parsed response.
  // Used by startBatch where files are pre-read upfront. Throws on any error.
  const scanDataUrl = async (dataUrl, signal) => {
    const base64Data = dataUrl.split(",")[1];
    const response = await scanFetch({ image: base64Data, mediaType: "image/jpeg" }, signal);
    if (response.status === 402) throw new Error("scan_limit_reached");
    if (response.status === 401) throw new Error(t('err.session'));
    if (response.status === 503) throw new Error(t('err.busy'));
    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`API ${response.status}: ${errorBody.slice(0, 200)}`);
    }
    return response.json();
  };

  // Barcode scans skip the vision model entirely: the number was decoded on the
  // device, so the server only has to look it up. One Discogs call, no upload.
  const processBarcode = async (code) => {
    setPhase("processing");
    setStatus(t('status.barcode'));
    setErrorMsg("");
    setImageUrl(null);
    try {
      const response = await scanFetch({ barcode: code }, undefined);
      if (response.status === 402) { setPhase("idle"); setShowPricingModal(true); return; }
      if (response.status === 401) throw new Error(t('err.session'));
      if (response.status === 503) throw new Error(t('err.busy'));
      if (!response.ok) throw new Error(`API ${response.status}`);
      const data = await response.json();
      if (data.status === "complete") {
        setRelease(data.release);
        setPendingCrates([]);
        setPhase("result");
        if (data.release.coverUrl) { const c = await extractDominantColor(data.release.coverUrl); setAccent(c); }
      } else if (data.status === "disambiguation") {
        setCandidates(data.candidates);
        setPriorSearch({ source: 'scan', list: data.candidates });
        setVisionData(data.vision);
        setPhase("disambiguation");
      } else if (data.status === "not_found") {
        // The barcode read fine, Discogs simply has no pressing carrying it --
        // common for older and underground vinyl. Point at the photo scan.
        setErrorMsg(t('err.noBarcode', { barcode: data.barcode }));
        setPhase("error");
      } else {
        throw new Error(data.error || t('err.unexpected'));
      }
    } catch (err) {
      console.error(err);
      setErrorMsg(err.message || t('err.barcodeFailed'));
      setPhase("error");
    }
  };

  const processImage = async (file) => {
    const controller = new AbortController();
    scanAbortRef.current = controller;
    setPhase("processing");
    setStatus(t('status.reading'));
    setErrorMsg("");
    try {
      const dataUrl = await resizeImage(file);
      setImageUrl(dataUrl);
      const color = await extractDominantColor(dataUrl);
      setAccent(color);
      await new Promise((r) => setTimeout(r, 400));
      setStatus(t('status.searching'));
      let data;
      try {
        data = await scanDataUrl(dataUrl, controller.signal);
      } catch (fetchErr) {
        if (fetchErr.message === "scan_limit_reached") {
          setPhase("idle");
          setShowPricingModal(true);
          return null;
        }
        throw fetchErr;
      }
      if (controller.signal.aborted) return;
      if (data.status === "disambiguation") {
        setCandidates(data.candidates);
        setPriorSearch({ source: 'scan', list: data.candidates });
        setVisionData(data.vision);
        setPhase("disambiguation");
      } else if (data.status === "complete") {
        setRelease(data.release);
        setPendingCrates([]);
        setPhase("result");
        const coverSrc = data.release.coverUrl || null;
        if (coverSrc) { const c = await extractDominantColor(coverSrc); setAccent(c); }
      } else {
        throw new Error(data.error || t('err.unexpected'));
      }
    } catch (err) {
      if (err.name === "AbortError") return null; // user cancelled; cancelScan already reset the UI
      console.error(err);
      setErrorMsg(err.message || t('err.identify'));
      setPhase("error");
    } finally {
      if (scanAbortRef.current === controller) scanAbortRef.current = null;
    }
  };

  const cancelScan = () => {
    scanAbortRef.current?.abort();
    scanAbortRef.current = null;
    reset();
  };

  // Home, unconditionally. The SCAN nav button only resets when it is coming
  // from another view, so that pressing it twice does not wipe a result you
  // are still looking at; the wordmark makes no such bargain -- it is the one
  // control that always means "take me back to the start".
  const goHome = () => {
    cancelScan();
    setAppView("scan");
  };

  const stopBatch = () => {
    scanAbortRef.current?.abort();
    scanAbortRef.current = null;
    // Don't reset() -- stay on batch view so user can see completed items
  };

  // Straight back to the pressings already fetched, whichever screen offered
  // them. No network, no Discogs quota: the list is still in state.
  const backToResults = () => {
    if (!priorSearch?.list?.length) return;
    if (priorSearch.source === 'manual') { setPhase("manual"); return; }
    setCandidates(priorSearch.list);
    setPhase("disambiguation");
  };

  const pickCandidate = async (candidate) => {
    const controller = new AbortController();
    scanAbortRef.current = controller;
    // 50s hard ceiling: abort the controller on timeout so the user never waits
    // forever. AbortSignal.any() is too new for all browsers, so use a timer instead.
    // The flag matters: an abort the USER asked for is handled by cancelScan,
    // which resets the view, but a timeout has nobody to do that. Returning on
    // both left the spinner turning for ever with no way out but Cancel.
    let timedOut = false;
    const pickTimeoutId = setTimeout(() => { timedOut = true; controller.abort(); }, 50000);
    setPhase("processing");
    setStatus(t('status.pulling'));
    setErrorMsg("");
    try {
      const response = await scanFetch({ discogsId: candidate.id, vision: visionData }, controller.signal);
      if (response.status === 401) throw new Error(t('err.session'));
      if (!response.ok) throw new Error(describeScanFailure(response.status));
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (data.status === "complete") {
        setRelease(data.release);
        setPendingCrates([]);
        setPhase("result");
        if (data.release.coverUrl) { const c = await extractDominantColor(data.release.coverUrl); setAccent(c); }
      } else {
        throw new Error(data.error || t('err.unexpected'));
      }
    } catch (err) {
      if (err.name === "AbortError" && !timedOut) return; // user cancelled; cancelScan reset the view
      console.error(err);
      setErrorMsg(timedOut
        ? t('err.releaseSlow')
        : (err.message || t('err.releaseFailed')));
      setPhase("error");
    } finally {
      clearTimeout(pickTimeoutId);
      if (scanAbortRef.current === controller) scanAbortRef.current = null;
    }
  };

  const saveRecord = (selectedCover, conditions = {}, addedCovers = [], { asCopy = false } = {}) => {
    if (!release) return;
    const coverUrl = selectedCover || release.coverUrl || imageUrl || null;
    // Covers the user added on the result screen are part of the record, not
    // scratch state: without this they vanish the moment the view unmounts.
    const extraImages = [
      ...(release.images || []),
      ...(imageUrl ? [imageUrl] : []),
      ...addedCovers,
    ];
    const toSave = { ...release, coverUrl, images: extraImages, mediaCondition: conditions.mediaCondition || '', sleeveCondition: conditions.sleeveCondition || '' };
    playSaveChime();
    addRecord(toSave, pendingCrates, { asCopy }).catch(err => setErrorMsg(t('err.syncFailed', { message: err.message })));
    setSavedId(`${release.artist}|${release.title}`);
    setSaveAnim({ release: toSave });
    setTimeout(() => setSaveAnim(null), 2200);
  };

  const reset = () => {
    setPhase("idle");
    setRelease(null);
    setImageUrl(null);
    setAccent({ r: 200, g: 200, b: 200 });
    setErrorMsg("");
    setCandidates([]);
    setVisionData(null);
    setPendingCrates([]);
    setSavedId(null);
    // The pressings offered for the last record are not offers about the next
    // one: a new scan must not be able to go "back" into someone else's list.
    setPriorSearch(null);
  };

  // NEW SCAN means exactly that: a clean scan screen with the viewfinder
  // already up, so working through a stack of records is one tap each.
  const newScan = () => {
    reset();
    setCameraOpen(true);
  };

  // Sync helper: keeps ref and state in lockstep so async callbacks always
  // read the latest queue without stale-closure issues.
  const syncQueue = (next) => {
    batchQueueRef.current = next;
    setBatchQueue(next);
  };

  const startBatch = async (files) => {
    const fileArray = Array.from(files);

    // Pre-read all files to data URLs immediately while file handles are fresh.
    // On Android, handles from a multi-file picker can become invalid if the tab
    // is backgrounded between selection and processing. Google Photos "Smart Storage"
    // also returns handles for cloud-only photos that fail to read later.
    // Batch uses 1200px / 0.8q (vs 1500px / 0.85 for single scan) to reduce
    // canvas memory pressure on mobile.
    const preloaded = await Promise.all(
      fileArray.map(file =>
        resizeImage(file, 1200, 0.8)
          .then(dataUrl => ({ dataUrl, error: null }))
          .catch(() => ({ dataUrl: null, error: t('err.imageRead') }))
      )
    );

    const items = preloaded.map(({ dataUrl, error }) => ({
      dataUrl,
      status: error ? "error" : "queued",
      errorMsg: error || null,
      release: null, candidates: null, vision: null,
      imageUrl: dataUrl || null,
    }));
    syncQueue(items);
    setAppView("batch");
    setBatchProcessing(true);

    let batchStopped = false;
    let currentItemController = null;

    // Wire into scanAbortRef so the "Stop" button can abort the in-flight item
    // and halt the queue. Don't call reset() on stop -- stay on the batch view.
    scanAbortRef.current = {
      abort: () => {
        batchStopped = true;
        currentItemController?.abort();
      },
    };

    // Always read from the ref before writing so concurrent resolveBatchDisambiguation
    // calls on other indices are never overwritten.
    for (let i = 0; i < items.length && !batchStopped; i++) {
      // Skip items that failed pre-read (already marked error above)
      if (items[i].status === "error") continue;

      const qPre = [...batchQueueRef.current];
      qPre[i] = { ...qPre[i], status: "processing" };
      syncQueue(qPre);

      currentItemController = new AbortController();
      // 50s per-item hard ceiling -- prevents a single scan from hanging the whole queue
      const timeoutId = setTimeout(() => currentItemController.abort(), 50000);

      try {
        const data = await scanDataUrl(items[i].dataUrl, currentItemController.signal);
        clearTimeout(timeoutId);
        const q = [...batchQueueRef.current];
        if (data.status === "complete") {
          q[i] = { ...q[i], status: "complete", release: data.release };
          const itemDataUrl = items[i].dataUrl;
          const batchRelease = !data.release.coverUrl && itemDataUrl ? { ...data.release, coverUrl: itemDataUrl } : data.release;
          syncQueue(q);
          // Crates are user-organisational, not derived from metadata. Genres
          // already flow into the record's tags inside recordFromRelease.
          addRecord(batchRelease, []).catch(console.error);
        } else if (data.status === "disambiguation") {
          q[i] = { ...q[i], status: "disambiguation", candidates: data.candidates, vision: data.vision };
          syncQueue(q);
        } else {
          q[i] = { ...q[i], status: "error", errorMsg: t('err.unexpected') };
          syncQueue(q);
        }
      } catch (batchErr) {
        clearTimeout(timeoutId);
        const errMsg = batchErr?.name === "AbortError" ? t('err.timedOut') : (batchErr?.message || t('err.unknown'));
        console.error(`[batch] item ${i} error:`, errMsg);
        const q = [...batchQueueRef.current];
        q[i] = { ...q[i], status: "error", errorMsg: errMsg };
        syncQueue(q);
      }
    }

    if (scanAbortRef.current && typeof scanAbortRef.current.abort === 'function') {
      scanAbortRef.current = null;
    }
    setBatchProcessing(false);
  };

  const resolveBatchDisambiguation = async (itemIdx, candidate) => {
    // Always read from ref so we never work from a stale render closure.
    // Multiple concurrent resolves each see the latest committed queue.
    const snapshot = [...batchQueueRef.current];
    const vision = snapshot[itemIdx]?.vision;

    snapshot[itemIdx] = { ...snapshot[itemIdx], status: "processing" };
    syncQueue(snapshot);

    try {
      const response = await scanFetch({ discogsId: candidate.id, vision }, AbortSignal.timeout(50000));
      if (!response.ok) throw new Error(describeScanFailure(response.status));
      const data = await response.json();
      // Re-snapshot from ref in case another resolve completed while we awaited
      const latest = [...batchQueueRef.current];
      if (data.status === "complete") {
        latest[itemIdx] = { ...latest[itemIdx], status: "complete", release: data.release };
        const disambigScanUrl = latest[itemIdx].imageUrl;
        const disambigRelease = !data.release.coverUrl && disambigScanUrl ? { ...data.release, coverUrl: disambigScanUrl } : data.release;
        addRecord(disambigRelease, []).catch(console.error);
      } else {
        latest[itemIdx] = { ...latest[itemIdx], status: "error", errorMsg: data.error || t('err.unexpected') };
      }
      syncQueue(latest);
    } catch (resolveErr) {
      const errMsg = resolveErr?.name === "AbortError" ? t('err.timedOut') : (resolveErr?.message || t('err.unknown'));
      console.error(`[batch] resolve item ${itemIdx} error:`, errMsg);
      const latest = [...batchQueueRef.current];
      latest[itemIdx] = { ...latest[itemIdx], status: "error", errorMsg: errMsg };
      syncQueue(latest);
    }
  };

  const allCrates = [...new Set(collection.flatMap((r) => r.crates || []))].sort();
  const accentRGB = `${accent.r}, ${accent.g}, ${accent.b}`;
  // The header is chrome, not artwork: the tab you are on has to look like the
  // tab you are on whatever colour the cover happened to be. Before a record
  // is read the accent is a pale grey, which on a near-white page made the
  // active tab the faintest of the four -- it read as disabled.
  const navAccentRGB = legibleAccentRGB(accent, isDark);

  const navItems = [
    { id: "scan", label: t('nav.scan'), icon: Scan },
    { id: "collection", label: collection.length ? t('nav.collectionN', { count: collection.length }) : t('nav.collection'), icon: VinylRecord},
    // Wishlist sits beside Collection because it is the same idea one step
    // earlier: records you have, records you are after. Trace inside it is
    // Resident-only, but the tab itself is not -- a locked tab teaches nobody
    // what they would be paying for.
    { id: "wishlist", label: t('nav.wishlist'), icon: Binoculars, locked: !can('wishlist') },
    // Tracks is a Selector feature. Free users still see the tab, with a lock:
    // hiding it means nobody ever discovers what they would be paying for.
    // The BPM sorter is what Resident buys, alongside Trace. Free and Selector
    // users still see the tab with a lock: hiding it means nobody discovers
    // what they would be paying for.
    ...(collection.length ? [{ id: "tracks", label: t('nav.tracks'), icon: MusicNotes, locked: !can('bpmSorter') }] : []),
  ];

  return (
    <div className="min-h-screen w-full relative overflow-x-hidden" style={{ background: "var(--bg-hex)", color: "var(--fg-hex)" }}>
      {/* Atmospheric accent glows — more prominent in light mode to show through glass */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute transition-all duration-[2500ms]" style={{ inset: 0, background: `radial-gradient(ellipse 70% 50% at 75% -5%, rgba(${accentRGB}, ${isDark ? 0.13 : 0.30}), transparent 55%)` }} />
        <div className="absolute transition-all duration-[2500ms]" style={{ inset: 0, background: `radial-gradient(ellipse 55% 45% at 15% 105%, rgba(${accentRGB}, ${isDark ? 0.08 : 0.22}), transparent 55%)` }} />
        <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse 100% 60% at 50% 0%, rgba(var(--fg),0.015), transparent 50%)" }} />
      </div>

      {/* Header — sticky, frosted glass so content scrolls cleanly underneath */}
      <header className="sticky top-0 z-30 px-4 sm:px-5 md:px-10 py-3 flex items-center justify-between gap-2 sm:gap-3" style={{ background: "rgba(var(--bg),0.80)", backdropFilter: "blur(24px) saturate(180%)", WebkitBackdropFilter: "blur(24px) saturate(180%)", borderBottom: "1px solid rgba(var(--fg),0.07)", paddingTop: "calc(0.75rem + env(safe-area-inset-top))" }}>
        {/* The wordmark is the way home, from anywhere and in any state --
            mid-scan, on a result, deep in the community. It aborts an
            in-flight scan the same way Cancel does rather than leaving a
            request running against a screen nobody is looking at. */}
        {/* The script lockup, white on dark and black on light.

            This is the tight one. The script is 1.36:1, so a 48px height
            gives it 65px of width, and its floor is about 110px: see SCRIPT
            in brand.js. It is taken as wide as the top bar can spare rather
            than as tall as the bar is, which is why the height here is set
            from a WIDTH and the row below it had to lose a little gap to pay
            for it. The nav row must not scroll sideways on a 360px phone --
            that is the thing the stacked block was brought in to fix, and
            stress/home.spec.mjs holds the line. */}
        <button type="button" onClick={goHome} aria-label={`${APP_NAME} home`}
          className="flex items-center shrink-0 transition-opacity hover:opacity-80"
          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>
          <img src={isDark ? SCRIPT.white : SCRIPT.black} alt={APP_NAME}
            className="block w-[84px] lg:w-[104px]" />
        </button>

        <nav className="vv-nav-row flex items-center gap-1 sm:gap-1.5 min-w-0 overflow-x-auto">
          {navItems.map(({ id, label, icon: Icon, badge, locked }) => (
            <button
              key={id}
              onClick={() => {
                if (locked) { setShowPricingModal(true); return; }
                if (id === "community") { openCommunityHome(); return; }
                setAppView(id);
                // Nav goes to the scan home screen and stops there. Opening the
                // viewfinder from here made the header button a one-way trip
                // into the camera with no way back to home. The camera is
                // reached from the tile on that screen, or from NEW SCAN.
                if (id === "scan" && appView !== "scan") reset();
              }}
              // The label is hidden below sm, which left these buttons with no
              // accessible name on exactly the screens most people use.
              aria-label={label}
              aria-current={appView === id ? 'page' : undefined}
              // The selected tab is the Skip pill (ReelPill): a solid body, a
              // keyline in the page colour, and a ring standing off it. On a
              // phone the bar leaves it about 44px, so there it folds to a coin
              // with the icon alone; from sm up it carries its name and the
              // icon in a disc. Acid in dark only: light mode is ink and white.
              className={appView === id
                ? "shrink-0 flex items-center gap-2 rounded-full font-mono font-bold uppercase text-[12px] tracking-[0.16em] transition-all p-[9px] sm:py-[5px] sm:pl-[18px] sm:pr-[5px]"
                : "shrink-0 flex items-center gap-1.5 px-2 py-1.5 rounded-full text-[14px] tracking-[0.12em] uppercase font-mono transition-all"}
              style={appView === id
                ? { background: isDark ? ACID : '#0a0a0d', color: isDark ? '#0d0c0a' : '#ffffff',
                    // Ring and keyline are drawn INSIDE the box: the nav row
                    // scrolls sideways, and anything outside a button (an
                    // outline, a shadow) is clipped top and bottom by it.
                    border: 'none', boxShadow: `inset 0 0 0 2px ${isDark ? ACID : '#0a0a0d'}, inset 0 0 0 4px ${isDark ? '#0d0c0a' : 'var(--bg-hex)'}` }
                : { background: "transparent", border: `1px solid rgba(var(--fg),${isDark ? 0.07 : 0.15})`, color: `rgba(var(--fg),${isDark ? 0.4 : 0.6})` }
              }
            >
              {appView === id ? (
                <>
                  <span className="sm:hidden relative inline-flex items-center"><Icon size={16} weight="bold" /></span>
                  <span className="hidden sm:inline whitespace-nowrap" style={{ marginRight: '-0.16em' }}>{label}</span>
                  <span aria-hidden="true" className="hidden sm:flex items-center justify-center rounded-full shrink-0"
                    style={{ width: 26, height: 26, background: isDark ? '#0d0c0a' : '#ffffff', color: isDark ? ACID : '#0a0a0d' }}>
                    <Icon size={13} weight="bold" />
                  </span>
                </>
              ) : (
              <>
              <span className="relative inline-flex items-center">
                <Icon size={16} weight="regular" />
                {badge > 0 && (
                  <span style={{ position: 'absolute', top: -5, right: -5, minWidth: 14, height: 14, borderRadius: 7, background: '#22c55e', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#000', lineHeight: 1, padding: '0 3px' }}>
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
                {locked && (
                  <span style={{ position: 'absolute', top: -5, right: -6, width: 13, height: 13, borderRadius: 7, background: 'rgba(var(--bg),0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: `rgba(var(--fg),${isDark ? 0.5 : 0.65})` }}>
                    <LockSimple size={9} weight="fill" />
                  </span>
                )}
              </span>
              {/* Unselected names wait for lg. From sm the selected tab is the
                  full pill, name and disc, and with three more names beside it
                  the row scrolled at 768 (and had always overflowed at 640). */}
              <span className="hidden lg:inline">{label}</span>
              </>
              )}
            </button>
          ))}
        </nav>

        {/* Community + Account pair */}
        {isSupabaseEnabled && user && (
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Community is chrome, not a tab: it is about people rather than
                records, and moving it here is what gives the tab row the space
                to stop wrapping. Its badge carries messages as well as
                notifications, because messages now live inside it. */}
            <button onClick={openCommunityHome} title={t('nav.community')} aria-label={t('nav.community')}
              aria-current={appView === 'community' ? 'page' : undefined}
              className="relative w-8 h-8 rounded-full flex items-center justify-center transition-opacity hover:opacity-70"
              style={appView === 'community'
                ? { border: `1px solid rgba(${navAccentRGB},0.45)`, background: `rgba(${navAccentRGB},0.12)`, color: `rgb(${navAccentRGB})` }
                : { border: '1px solid rgba(var(--fg),0.18)', background: 'rgba(var(--fg),0.06)', color: 'rgba(var(--fg),0.55)' }}>
              <Users size={16} weight={appView === 'community' ? 'fill' : 'regular'} />
              {(notifCount + msgUnread) > 0 && (
                <span style={{ position: 'absolute', top: -3, right: -3, minWidth: 14, height: 14, borderRadius: 7, background: '#22c55e', fontSize: 13, fontWeight: 700, color: '#000', fontFamily: 'monospace', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 3px' }}>
                  {(notifCount + msgUnread) > 9 ? '9+' : (notifCount + msgUnread)}
                </span>
              )}
            </button>
            <button onClick={() => setShowAccount(true)} title={t('nav.account')}
              className={`w-8 h-8 rounded-full overflow-hidden flex items-center justify-center transition-opacity hover:opacity-70${profile?.avatar_url ? '' : ' vv-avatar-fallback'}`}
              style={profile?.avatar_url
                ? { border: "1px solid rgba(var(--fg),0.18)", background: "rgba(var(--fg),0.06)" }
                : undefined}>
              {profile?.avatar_url
                ? <img src={profile.avatar_url} alt={t('nav.profile')} className="w-full h-full object-cover" />
                : (() => { const SpaceIcon = spaceIconFor(profile || { id: user?.id, email: user?.email }); return <SpaceIcon size={17} weight="regular" />; })()
              }
            </button>
          </div>
        )}
      </header>

      {/* Main */}
      <main className="relative px-5 md:px-10 pb-20 max-w-7xl mx-auto">
        {appView === "admin" && (
          <AdminPanel onBack={() => setAppView("collection")} onFeatureTiersChanged={reloadFeatureTiers} collection={collection} />
        )}
        {appView === "scan" && (
          <>
            {phase === "idle" && <IdleView showCamera={cameraOpen} setShowCamera={setCameraOpen} onUpload={processImage} onBarcode={processBarcode} onBatch={startBatch} onAddRecordsBulk={addRecordsBulk} onUpdateRecord={updateRecord} onRemoveRecord={removeRecord} userId={userId} onReload={reloadFromCloud} accentRGB={accentRGB} greeting={greeting} collection={collection} onManual={() => setPhase("manual")} canImport={can('bulkImport')} onUpsell={() => setShowPricingModal(true)} />}
            {phase === "processing" && <ProcessingView imageUrl={imageUrl} status={status} accentRGB={accentRGB} onCancel={cancelScan} />}
            {phase === "manual" && (
              <ManualSearchView
                initial={visionData} accentRGB={accentRGB} onPick={pickCandidate} onCancel={reset}
                priorSearch={priorSearch?.source === 'manual' ? priorSearch : null}
                onResults={(list, query) => setPriorSearch({ source: 'manual', list, query })}
              />
            )}
            {phase === "disambiguation" && (
              <>
                <div className="flex justify-center pt-4 pb-1">
                  <button onClick={newScan} className="text-[14px] tracking-[0.15em] uppercase font-mono px-5 py-2 rounded-full transition-all" style={{ border: "1px solid rgba(var(--fg),0.10)", color: "rgba(var(--fg),0.40)", background: "rgba(var(--fg),0.03)" }}>
                    {t('result.newScan')}
                  </button>
                </div>
                <DisambiguationView candidates={candidates} vision={visionData} imageUrl={imageUrl} accentRGB={accentRGB} onPick={pickCandidate} onManual={() => setPhase("manual")} />
              </>
            )}
            {phase === "result" && release && (
              <ResultView release={release} imageUrl={imageUrl} accentRGB={accentRGB} userId={userId} pendingCrates={pendingCrates} setPendingCrates={setPendingCrates} allCrates={allCrates} onSave={saveRecord} saved={!!savedId} onBpmDetected={updateReleaseBpm} onHotToggle={toggleReleaseHot} onReset={reset} onNewScan={newScan} onManual={() => setPhase("manual")} onBackToResults={priorSearch?.list?.length > 1 ? backToResults : null} collection={collection} smartCrateNames={smartCrateNames} />
            )}
            {phase === "error" && <ErrorView message={errorMsg} onReset={reset} onManual={() => setPhase("manual")} onSignOut={signOut} />}
          </>
        )}
        {appView === "collection" && (
          <CollectionView collection={collection} syncedIds={syncedIds} accentRGB={accentRGB} accessToken={accessToken} userId={userId} onRemove={removeRecord} onUpdate={updateRecord} onRenameCrate={renameCrate} onDeleteCrate={deleteCrate} onDownloadCSV={() => downloadCSV(collection)} labelSelectMode={labelSelectMode} selectedForLabels={selectedForLabels} showBatchLabelModal={showBatchLabelModal} onToggleLabelSelect={toggleLabelSelect} onEnterLabelMode={enterLabelMode} onExitLabelMode={exitLabelMode} onShowBatchLabelModal={setShowBatchLabelModal} smartCrateNames={smartCrateNames} smartCrateMeta={smartCrateMeta} onSmartCratesApplied={applySmartCrates} profile={profile} onUpdatePreferences={updatePreferences} canSmartCrates={can('smartCrates')} onUpsell={() => setShowPricingModal(true)} />
        )}
        {appView === "wishlist" && can('wishlist') && (
          <WishlistView
            userId={userId}
            accessToken={accessToken}
            isLight={!isDark}
            canTrace={can('trace')}
            onUpsell={() => setShowPricingModal(true)}
          />
        )}
        {appView === "tracks" && can('bpmSorter') && (
          <TracksView collection={collection} accentRGB={accentRGB} onUpdate={updateRecord} accessToken={accessToken} />
        )}
        {appView === "batch" && (
          <BatchView queue={batchQueue} processing={batchProcessing} onResolve={resolveBatchDisambiguation} onBatch={startBatch} onStop={stopBatch} accentRGB={accentRGB} onSignOut={signOut} />
        )}
        {appView === "about" && <AboutView accentRGB={accentRGB} />}
        {appView === "community" && (
          <CommunityView
            currentUser={user}
            currentProfile={profile}
            accentRGB={accentRGB}
            profileUsername={profileUsername}
            onOpenProfile={openProfile}
            onOpenHome={openCommunityHome}
            onOpenAccount={() => setShowAccount(true)}
            onOpenMessages={() => { setChatRecipient(null); setChatOpen(true); }}
            messageUnread={msgUnread}
            collection={collection}
            onOpenChat={(recipient) => { setChatRecipient(recipient); setChatOpen(true); }}
            onlineUsers={onlineUsers}
          />
        )}

      </main>

      <SiteFooter accentRGB={accentRGB}
        onOpenAbout={() => { setAppView("about"); window.scrollTo({ top: 0, behavior: "smooth" }); }}
        onOpenPlans={() => setShowPricingModal(true)} />

      {/* Chat panel overlay */}
      {chatOpen && user && (
        <ChatPanel
          currentUser={user}
          accentRGB={accentRGB}
          isDark={isDark}
          initialRecipient={chatRecipient}
          onClose={() => { setChatOpen(false); setChatRecipient(null); }}
          onUnreadChange={setMsgUnread}
          onlineUsers={onlineUsers}
        />
      )}

      {saveAnim && <SaveConfirmation release={saveAnim.release} accentRGB={accentRGB} />}

      {/* Badge unlock takes the whole screen, so it waits its turn: never over a
          running batch, and never on top of the account panel it links to. */}
      {pendingBadge && !batchProcessing && !showAccount && !showBadges && (
        <BadgeCelebration
          key={pendingBadge.suite.id}
          badge={pendingBadge.tier}
          suite={pendingBadge.suite}
          count={badgeValues[pendingBadge.suite.id] || 0}
          celebrated={suiteLedger(ledger, pendingBadge.suite.id).celebrated}
          onClose={() => setBadgeQueue(q => q.slice(1))}
          // The panel shows every suite, so the cards still queued are on it.
          onViewBadges={() => { setBadgeQueue([]); setShowBadges(true); }}
        />
      )}

      {showBadges && (
        <BadgesPanel
          values={badgeValues}
          ledger={ledger}
          dates={badgeDates}
          onClose={() => setShowBadges(false)}
        />
      )}

      {showAccount && (
        <AccountModal
          user={user}
          profile={profile}
          accentRGB={accentRGB}
          isDark={isDark}
          onOpenBadges={() => { setShowAccount(false); setShowBadges(true); }}
          onToggleTheme={toggleTheme}
          onClose={() => setShowAccount(false)}
          onSignOut={() => { setShowAccount(false); signOut(); }}
          onUpdateDisplayName={updateDisplayName}
          onUpdateProfile={updateProfile}
          onUpdateAvatar={updateAvatar}
          onViewProfile={(username) => { setShowAccount(false); openProfile(username); }}
          onPrintLabels={() => { setShowAccount(false); setAppView('collection'); enterLabelMode(); }}
          onDownloadCSV={() => downloadCSV(collection)}
          onAddRecordsBulk={addRecordsBulk}
          collection={collection}
          onUpdateRecord={updateRecord}
          onRemoveRecord={removeRecord}
          onReload={reloadFromCloud}
          isAdmin={isAdmin}
          onOpenAdmin={() => { setShowAccount(false); setAppView('admin'); }}
          onUpgrade={() => { setShowAccount(false); setShowPricingModal(true); }}
          canImport={can('bulkImport')}
          tier={tier}
          isPaid={isPaid}
          onManageSubscription={openPortal}
        />
      )}

      {showPricingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
          onClick={() => setShowPricingModal(false)}>
          {/* Acid card on the scrim: the tier panels are drawn as ink keylines
              on acid, so they need the acid ground to read at all. */}
          <div className="vv-pricing-wrap" style={{ width: '100%', padding: '20px 16px 18px', margin: '0 16px', borderRadius: 24, background: '#cafe04', maxHeight: '92vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
            <TierCarousel onGetStarted={() => setShowPricingModal(false)} onCheckout={startCheckout} />
            <button onClick={() => setShowPricingModal(false)}
              style={{ display: 'block', margin: '16px auto 0', fontSize: 13, fontFamily: 'monospace', color: 'rgba(8,8,12,0.55)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
              Close
            </button>
          </div>
        </div>
      )}

      <PWAInstallBanner accentRGB={accentRGB} />
    </div>
  );
}

// ----- PWA install -----------------------------------------------------------

// Detects install eligibility across platforms. Android/desktop Chromium fires
// `beforeinstallprompt`, which we capture for a custom button. iOS Safari has no
// such event -- the only path is the Share sheet -> "Add to Home Screen", so we
// surface instructions there instead. Hidden once the app runs standalone.
function usePwaInstall() {
  const isStandalone = () =>
    (typeof window !== 'undefined' &&
      ((window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        window.navigator.standalone === true));

  const [deferred, setDeferred] = useState(null);
  const [installed, setInstalled] = useState(isStandalone);

  useEffect(() => {
    const onBIP = (e) => { e.preventDefault(); setDeferred(e); };
    const onInstalled = () => { setInstalled(true); setDeferred(null); };
    window.addEventListener('beforeinstallprompt', onBIP);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBIP);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIOS = /iphone|ipad|ipod/i.test(ua) && !window.MSStream;

  const promptInstall = async () => {
    if (!deferred) return false;
    deferred.prompt();
    const choice = await deferred.userChoice.catch(() => ({ outcome: 'dismissed' }));
    if (choice.outcome === 'accepted') setInstalled(true);
    setDeferred(null);
    return choice.outcome === 'accepted';
  };

  return { installed, isIOS, canInstall: !!deferred, promptInstall };
}

const PWA_DISMISS_KEY = 'vv_pwa_install_dismissed';

function PWAInstallBanner({ accentRGB }) {
  const { installed, isIOS, canInstall, promptInstall } = usePwaInstall();
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem(PWA_DISMISS_KEY) === '1'; } catch { return false; }
  });
  const [showIosSteps, setShowIosSteps] = useState(false);

  const dismiss = () => {
    setDismissed(true);
    try { localStorage.setItem(PWA_DISMISS_KEY, '1'); } catch { /* private mode */ }
  };

  // Nothing to offer: already installed, dismissed, or a browser with neither
  // the install event (Chromium) nor iOS's Add-to-Home-Screen path.
  if (installed || dismissed) return null;
  if (!canInstall && !isIOS) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pointer-events-none">
      <div className="mx-auto max-w-md rounded-2xl p-4 pointer-events-auto"
        style={{ background: 'rgba(var(--bg),0.95)', backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)', border: '1px solid rgba(var(--fg),0.12)', boxShadow: '0 24px 60px -12px rgba(0,0,0,0.4)', animation: 'fadeUp 0.4s ease-out both' }}>
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: `rgba(${accentRGB},0.15)`, border: `1px solid rgba(${accentRGB},0.3)` }}>
            <DeviceMobile size={20} style={{ color: `rgb(${accentRGB})` }} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-display text-white/90 mb-0.5">{t('pwa.title', { app: APP_NAME })}</div>
            <div className="text-[12.5px] font-mono leading-relaxed text-white/45">
              {t('pwa.body')}
            </div>

            {!showIosSteps && (
              <div className="flex items-center gap-2 mt-3">
                {canInstall ? (
                  <button onClick={async () => { const ok = await promptInstall(); if (ok) dismiss(); }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12px] tracking-[0.12em] uppercase font-mono transition-all"
                    style={{ background: `rgba(${accentRGB},0.18)`, border: `1px solid rgba(${accentRGB},0.4)`, color: `rgb(${accentRGB})` }}>
                    <DownloadSimple size={14} weight="bold" />{t('pwa.install')}
                  </button>
                ) : (
                  <button onClick={() => setShowIosSteps(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[12px] tracking-[0.12em] uppercase font-mono transition-all"
                    style={{ background: `rgba(${accentRGB},0.18)`, border: `1px solid rgba(${accentRGB},0.4)`, color: `rgb(${accentRGB})` }}>
                    <Export size={14} weight="bold" />{t('pwa.how')}
                  </button>
                )}
                <button onClick={dismiss}
                  className="px-3 py-2 rounded-full text-[12px] tracking-[0.12em] uppercase font-mono transition-all"
                  style={{ color: 'rgba(var(--fg),0.45)' }}>
                  {t('common.notNow')}
                </button>
              </div>
            )}

            {showIosSteps && (
              <div className="mt-3 text-[12.5px] font-mono text-white/55 space-y-1.5">
                <div className="flex items-center gap-2"><span style={{ color: `rgb(${accentRGB})` }}>1.</span> {t('pwa.step1a')} <Export size={14} className="inline -mt-0.5" /> {t('pwa.step1b')}</div>
                <div className="flex items-center gap-2"><span style={{ color: `rgb(${accentRGB})` }}>2.</span> {t('pwa.step2')} <span className="text-white/80">{t('pwa.addHome')}</span></div>
                <div className="flex items-center gap-2"><span style={{ color: `rgb(${accentRGB})` }}>3.</span> {t('pwa.step3a')} <span className="text-white/80">{t('pwa.add')}</span>{t('pwa.step3b')}</div>
                <button onClick={dismiss} className="mt-1 px-3 py-1.5 rounded-full text-[11px] tracking-[0.12em] uppercase font-mono" style={{ color: 'rgba(var(--fg),0.45)', border: '1px solid rgba(var(--fg),0.12)' }}>{t('common.gotIt')}</button>
              </div>
            )}
          </div>

          <button onClick={dismiss} className="shrink-0 -mr-1 -mt-1 p-1 transition-opacity hover:opacity-70" aria-label={t('common.dismiss')}>
            <X size={15} className="text-white/40" />
          </button>
        </div>
      </div>
    </div>
  );
}

// ----- SaveConfirmation (pill toast, audio does the heavy lifting) -----------

function SaveConfirmation({ release, accentRGB }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => { const tk = setTimeout(() => setLeaving(true), 1600); return () => clearTimeout(tk); }, []);

  return (
    <div style={{
      position: 'fixed', top: 68, left: '50%', zIndex: 300, pointerEvents: 'none',
      animation: leaving
        ? 'bannerOut 0.32s cubic-bezier(0.4,0,1,1) forwards'
        : 'bannerIn 0.36s cubic-bezier(0.34,1.4,0.64,1) forwards',
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10, padding: '9px 16px 9px 10px',
        borderRadius: 48, whiteSpace: 'nowrap', maxWidth: 'min(88vw, 340px)',
        background: 'rgba(8,8,14,0.90)', backdropFilter: 'blur(32px)',
        WebkitBackdropFilter: 'blur(32px)',
        border: `1px solid rgba(${accentRGB},0.36)`,
        boxShadow: `0 8px 32px -8px rgba(0,0,0,0.75), 0 0 22px -6px rgba(${accentRGB},0.40)`,
      }}>
        <div style={{
          width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
          background: `rgba(${accentRGB},0.16)`, border: `1px solid rgba(${accentRGB},0.38)`,
          display: 'flex', alignItems: 'center', justifyContent: 'center', color: `rgb(${accentRGB})`,
        }}>
          <Check size={14} weight="bold" />
        </div>
        <div style={{ overflow: 'hidden', minWidth: 0 }}>
          <div style={{ fontSize: 11, fontFamily: 'monospace', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'rgba(var(--fg),0.35)', marginBottom: 1.5 }}>{t('save.added')}</div>
          <div style={{ fontSize: 14, color: 'rgba(var(--fg),0.85)', fontStyle: 'italic', overflow: 'hidden', textOverflow: 'ellipsis' }}>{release.artist} — {release.title}</div>
        </div>
        <VinylRecord size={15} weight="fill" style={{ color: `rgba(${accentRGB},0.65)`, flexShrink: 0, marginLeft: 2 }} />
      </div>
    </div>
  );
}

// ----- IdleView --------------------------------------------------------------

// The brand acid, as used by the splash and the walkthrough. Named once so the
// icon tiles cannot drift away from it.
const ACID = '#CAFE04';

// The home screen's four ways in share one icon set, drawn here rather than
// borrowed from the icon libraries: the old row mixed a grid, an export arrow
// and a magnifier from different families, and read as three unrelated
// glyphs. Each is a 24-unit stroke drawing in currentColor.
//   scan   a viewfinder framing a record
//   photos a stack of pictures
//   import a cloud with an arrow going up into it
//   search a magnifier
function AddIcon({ kind, size = 24 }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, style: { flexShrink: 0 } };
  if (kind === 'scan') return (
    <svg {...common}><path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" /></svg>);
  if (kind === 'photos') return (
    <svg {...common}><rect x="7" y="7" width="14" height="14" rx="2" /><path d="M17 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2" /><path d="M7 17l4-4 3 3 2-2 5 5" /></svg>);
  if (kind === 'import') return (
    <svg {...common}><path d="M7 18.5H6.5a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 17.6 8.1 4.75 4.75 0 0 1 17.5 18.5H17" /><path d="M12 20v-8M8.75 15.25 12 12l3.25 3.25" /></svg>);
  return (
    <svg {...common}><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21" /></svg>);
}

function addTileStyle(delay) {
  return { minHeight: 104, padding: 14, borderRadius: 16, border: '1.5px solid rgba(var(--fg),0.18)',
    color: 'rgb(var(--fg))', animationDelay: delay, boxSizing: 'border-box' };
}

// Titles in the display serif and the short line in mono caps: the type the
// rest of the app sets headings and labels in. Bold Hanken was tried here and
// read as a different product dropped into the page.
function AddTileText({ title, sub }) {
  return (
    <span className="block min-w-0">
      <span className="block font-display text-[21px] leading-none tracking-[-0.01em] truncate">{title}</span>
      <span className="block text-[10px] tracking-[0.14em] uppercase font-mono leading-[1.25] mt-1.5" style={{ color: 'rgba(var(--fg),0.6)' }}>{sub}</span>
    </span>
  );
}

function IdleView({ onUpload, onBarcode, onBatch, onAddRecordsBulk, onUpdateRecord, onRemoveRecord, userId, onReload, accentRGB, greeting, collection = [], onManual, showCamera, setShowCamera, canImport = true, onUpsell }) {
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  // What the scan card's bottom rule says. Recomputed only when the
  // collection changes: the label is a calendar day, so it cannot go stale
  // inside a session in any way a user would notice.
  const stats = useMemo(() => homeStats(collection), [collection]);
  // Same hook the account panel uses, so a list imported from here is matched
  // and de-duplicated by exactly the same rules.
  const {
    fileImporting, fileProgress, fileResult, fileError, fileItems,
    importFileRef, importListRef, resetFileImport, handleImportFile,
    stopImport, fileConfirm, confirmImport,
    unmatchedCount, retryUnmatched,
    duplicateCount, confirmDedupe, removeDuplicateDrafts,
  } = useFileImport(onAddRecordsBulk, { collection, onUpdateRecord, onRemoveRecord, userId, onReload, canImport, onUpsell });
  const [recs, setRecs] = useState([]);
  const [recsSource, setRecsSource] = useState([]);

  useEffect(() => {
    const CACHE_KEY = 'vv_recs_v4';
    const CACHE_TTL = 24 * 60 * 60 * 1000;

    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (cached && Date.now() - cached.ts < CACHE_TTL && cached.results?.length) {
        setRecs(cached.results);
        setRecsSource(cached.source || []);
        return;
      }
    } catch {}

    const labelCounts = {}, artistCounts = {}, genreCounts = {};
    for (const record of collection) {
      if (record.label) labelCounts[record.label] = (labelCounts[record.label] || 0) + 1;
      if (record.artist) artistCounts[record.artist] = (artistCounts[record.artist] || 0) + 1;
      for (const g of (record.genres || [])) genreCounts[g] = (genreCounts[g] || 0) + 1;
      for (const tk of (record.tags || [])) genreCounts[tk] = (genreCounts[tk] || 0) + 1;
    }
    const topLabels  = Object.entries(labelCounts).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([l]) => l);
    const topArtists = Object.entries(artistCounts).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([a]) => a);
    const topGenres  = Object.entries(genreCounts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g]) => g);

    if (!topLabels.length && !topArtists.length) return;
    const source = topLabels.slice(0, 3);
    setRecsSource(source);

    const params = new URLSearchParams();
    if (topLabels.length)  params.set('labels',  topLabels.join(','));
    if (topArtists.length) params.set('artists', topArtists.join(','));
    if (topGenres.length)  params.set('genres',  topGenres.join(','));

    freshAccessToken(null)
      .then(token => fetch(`/api/recommendations?${params}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }))
      .then(r => r.ok ? r.json() : { results: [] })
      .then(data => {
        const results = data.results || [];
        setRecs(results);
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ results, source, ts: Date.now() })); } catch {}
      })
      .catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCapture = (file) => {
    setShowCamera(false);
    onUpload(file);
  };

  const handleBarcode = (code) => {
    setShowCamera(false);
    onBarcode?.(code);
  };

  return (
    <div className="pt-10 md:pt-20 flex flex-col items-center">
      {/* Heading section - left-aligned. The margin below it used to be
          mb-14/mb-20, which put ~140px of nothing between the greeting and
          the first tap target and pushed the routes down a phone screen. */}
      <div className="w-full max-w-xl mb-7 md:mb-9">
        {/* The tagline, in the slot that used to name the screen.
            "New scan" was a label for somewhere you had already navigated to,
            and the two real NEW SCAN controls (on the disambiguation and
            result screens) are where that word actually does work. This is
            the one screen everybody lands on, so the line is read once on
            arrival rather than parked over every screen in the app. It keeps
            the slot's own mono voice rather than the logo's Hanken setting:
            it is sitting in the app's eyebrow position, not under the
            lozenge, and borrowing the lockup's typography outside the lockup
            is how a wordmark stops being a wordmark. */}
        <div className="text-[13px] tracking-[0.35em] uppercase mb-5 text-white/30 font-mono">{t('home.tagline')}</div>
        <h1 className="text-[32px] md:text-[48px] leading-[0.95] mb-5 font-display tracking-tight text-left" style={{ animation: 'fadeUp 0.4s ease-out' }}>
          {greeting
            ? <>{greeting.split('.')[0]}{/[?!]$/.test(greeting.split('.')[0]) ? '' : '.'}<br /><span className="text-white/35">{greeting.split('.').slice(1).join('.').trim()}</span></>
            : <>{t('home.headA')}<br /><span className="text-white/35">{t('home.headB')}</span></>
          }
        </h1>
        {/* Explains the app to someone who has not used it yet. Once they have
            saved their first record they know what it does, so it retires
            itself rather than taking up the top of the screen forever. */}
        {collection.length === 0 && (
          <p className="text-white/45 text-sm max-w-lg leading-relaxed">
            {t('home.intro')}
          </p>
        )}
      </div>

      {/* The counter and the four ways in.
          The collection is the hero: its size, set big and filled in the
          headline serif (Instrument Serif, the same face as the greeting),
          with the day it last grew on the line beneath. Picked over a Fraunces
          outline, a spec-sheet label, a vertical poster numeral and a Swiss
          grid: it is the one that reads as the rest of the app. The face has
          a single weight, so its presence comes from size, not weight. An
          empty collection shows no counter at all rather than a zero.
          Scan is the one filled object. Light mode carries no acid at all:
          ink with paper type there, acid with ink type only in dark. */}
      <div className="max-w-xl mx-auto w-full">
        {stats.count > 0 && (() => {
          const n = fmtNum(stats.count);
          // Sized to the longest it can be, not to the test data. Measured:
          // Instrument Serif runs about 0.49em a digit and 0.24em a separator,
          // and each step keeps the number under 310px, inside a 360px screen.
          const size = n.length <= 3 ? 196 : n.length <= 5 ? 140 : n.length <= 6 ? 115 : 97;
          return (
            <div data-home-counter="" className="vv-add-card mb-6 mt-4">
              <div data-home-count="" className="font-display whitespace-nowrap"
                style={{ fontVariantNumeric: 'lining-nums tabular-nums',
                  fontSize: size, lineHeight: 0.74, letterSpacing: '-0.01em', marginLeft: -Math.round(size * 0.03) }}>{n}</div>
              {/* Wraps rather than truncates: "Records in the crate" plus a month
                  and year is wider than a 360px screen in German. */}
              <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[11px] tracking-[0.16em] uppercase font-mono" style={{ color: 'rgba(var(--fg),0.6)' }}>
                <span>{t('home.counterLabel', { count: stats.count })}</span>
                {stats.lastAdded && (
                  <span className="shrink-0 whitespace-nowrap">{t('home.lastAddedLabel')} <span data-home-last="" style={{ color: 'rgb(var(--fg))', fontWeight: 700 }}>{stats.lastAdded}</span></span>
                )}
              </div>
            </div>
          );
        })()}

        <button type="button" onClick={() => setShowCamera(true)} aria-label={t('home.scanAria')}
          className="vv-add-card w-full flex items-center gap-4 text-left transition-all hover:brightness-110 active:scale-[0.98]"
          style={{ height: 72, padding: '0 20px', borderRadius: 16, border: 'none', cursor: 'pointer',
            background: isLight ? '#08080c' : ACID, color: isLight ? '#ffffff' : '#08080c',
            boxShadow: isLight ? 'none' : '0 18px 44px -22px rgba(202,254,4,0.55)' }}>
          <AddIcon kind="scan" size={30} />
          <span className="flex-1 min-w-0 flex flex-col">
            <span className="font-display text-[27px] leading-none tracking-[-0.015em] truncate">{t('home.scanTitle')}</span>
            <span className="mt-1.5 text-[10.5px] tracking-[0.16em] uppercase font-mono truncate" style={{ opacity: 0.7 }}>{t('home.scanSub')}</span>
          </span>
        </button>

        {/* Three equal ways to bring in records you are not holding. Search is
            one of them rather than a footnote under them: for anyone who knows
            what they own, typing the artist is the fastest route in. */}
        <div className="grid grid-cols-3 gap-2.5 mt-2.5">
          {/* A label rather than a button: it delegates to the file input
              inside it. */}
          <label className="vv-add-card flex flex-col justify-start gap-3 cursor-pointer transition-all hover:brightness-125 active:scale-[0.98]"
            style={addTileStyle('90ms')} aria-label={t('home.photosAria')}>
            <AddIcon kind="photos" />
            <AddTileText title={t('home.photos')} sub={t('home.photosSub')} />
            <input type="file" accept="image/*" multiple className="hidden"
              onChange={(e) => { if (e.target.files?.length) onBatch(e.target.files); }} />
          </label>
          {/* The input is a sibling, not a child: a button may not contain
              another control. */}
          <input ref={importFileRef} type="file" accept=".csv,.txt,.tsv,text/plain,text/csv,text/tab-separated-values" className="hidden" onChange={handleImportFile} />
          {/* Gated on Selector. It stays on the screen with a lock rather than
              disappearing: one of the four ways in going missing is a worse
              answer than one of them naming its price. */}
          <button type="button"
            onClick={() => { if (!canImport) { onUpsell?.(); return; } importFileRef.current?.click(); }}
            aria-label={canImport ? t('home.fileAria') : t('home.fileLocked')}
            className="vv-add-card flex flex-col justify-start gap-3 text-left transition-all hover:brightness-125 active:scale-[0.98]"
            style={{ ...addTileStyle('140ms'), background: 'none', cursor: 'pointer' }}>
            {/* The upload icon stays when the tile is locked, so the tile
                still says what it does; the lock is a badge in the corner. */}
            <span className="flex items-start justify-between w-full">
              <AddIcon kind="import" />
              {!canImport && <LockSimple size={14} weight="fill" style={{ color: 'rgba(var(--fg),0.55)' }} />}
            </span>
            <AddTileText title={t('home.file')} sub={t('home.fileSub')} />
          </button>
          {onManual && (
            <button type="button" onClick={onManual} aria-label={t('home.searchAria')}
              className="vv-add-card flex flex-col justify-start gap-3 text-left transition-all hover:brightness-125 active:scale-[0.98]"
              style={{ ...addTileStyle('190ms'), background: 'none', cursor: 'pointer' }}>
              <AddIcon kind="search" />
              <AddTileText title={t('home.search')} sub={t('home.searchSub')} />
            </button>
          )}
        </div>
      </div>

      {showCamera && <CameraModal onCapture={handleCapture} onBarcode={handleBarcode} onClose={() => setShowCamera(false)} />}

      {/* Import progress. A sheet rather than inline, so a long list does not
          push the three cards off the screen they were just made to fit. */}
      {(fileImporting || fileResult || fileError || fileConfirm) && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
          style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
          onClick={() => { if (!fileImporting && !fileConfirm) resetFileImport(); }}>
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-6"
            style={{ background: 'rgba(var(--bg),0.97)', border: '1px solid rgba(var(--fg),0.10)', boxShadow: '0 32px 64px rgba(0,0,0,0.5)', maxHeight: '92vh', overflowY: 'auto' }}
            onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 style={{ fontSize: 18, fontWeight: 600, color: 'rgba(var(--fg),0.9)' }}>{t('import.title')}</h2>
              {!fileImporting && (
                <button onClick={resetFileImport} aria-label={t('import.close')}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'rgba(var(--fg),0.45)', display: 'flex' }}>
                  <X size={16} />
                </button>
              )}
            </div>

            {fileConfirm && !fileImporting && (
              <ImportShapeWarning
                shape={fileConfirm.shape}
                rowCount={fileConfirm.rows.length}
                onReleases={() => confirmImport('releases')}
                onAsIs={() => confirmImport('asis')}
                onCancel={resetFileImport}
              />
            )}

            {fileError && !fileImporting && !fileResult && (
              <p style={{ fontSize: 14, color: '#fca5a5', fontFamily: 'monospace', marginBottom: 12 }}>{fileError}</p>
            )}

            {fileImporting && (
              <>
                <div style={{ height: 6, borderRadius: 3, background: 'rgba(var(--fg),0.06)', overflow: 'hidden', marginBottom: 8 }}>
                  <div style={{ height: '100%', borderRadius: 3, background: 'rgba(var(--fg),0.35)', width: fileProgress.total > 0 ? `${Math.min((fileProgress.done / fileProgress.total) * 100, 100)}%` : '0%', transition: 'width 0.3s' }} />
                </div>
                <p style={{ fontSize: 14, fontFamily: 'monospace', color: 'rgba(var(--fg),0.5)', marginBottom: 8 }}>
                  {fileProgress.done} / {fileProgress.total} · {t('import.matched', { count: fileProgress.matched })}
                </p>
                <ImportStatusList items={fileItems} listRef={importListRef} />
                <button onClick={stopImport}
                  style={{ fontSize: 14, fontFamily: 'monospace', color: 'rgba(var(--fg),0.4)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                  {t('import.stop')}
                </button>
              </>
            )}

            {!fileImporting && fileResult && (
              <>
                <ImportSummary result={fileResult} total={fileProgress.total} />
                <div style={{ marginTop: 8 }}><ImportStatusList items={fileItems} listRef={importListRef} /></div>
                <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                  <button onClick={resetFileImport}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 9, fontSize: 15, fontWeight: 600, color: 'var(--bg-hex)', background: 'rgba(var(--fg),0.9)', border: 'none', cursor: 'pointer' }}>
                    {t('common.done')}
                  </button>
                  {unmatchedCount > 0 && (
                    <button onClick={retryUnmatched}
                      style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 9, fontSize: 15, fontWeight: 600, color: 'rgba(var(--fg),0.75)', background: 'transparent', border: '1px solid rgba(var(--fg),0.2)', cursor: 'pointer' }}>
                      {t('import.matchUnmatched', { count: unmatchedCount })}
                    </button>
                  )}
                  {duplicateCount > 0 && (
                    <button onClick={removeDuplicateDrafts}
                      style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 9, fontSize: 15, fontWeight: 600, color: confirmDedupe ? '#fca5a5' : 'rgba(var(--fg),0.75)', background: 'transparent', border: `1px solid ${confirmDedupe ? 'rgba(252,165,165,0.5)' : 'rgba(var(--fg),0.2)'}`, cursor: 'pointer' }}>
                      {confirmDedupe ? t('import.dedupeConfirm', { count: duplicateCount }) : t('import.dedupe', { count: duplicateCount })}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Recommendations */}
      {recs.length > 0 && (
        <div className="mt-14 w-full" style={{ animation: 'fadeUp 0.5s ease-out 0.15s both' }}>
          <div className="mb-4">
            <div className="text-[13px] tracking-[0.35em] uppercase font-mono whitespace-nowrap" style={{ color: `rgba(var(--fg),${isLight ? 0.55 : 0.3})` }}>{t('home.picked')}</div>
            {recsSource.length > 0 && (
              <div className="text-[11px] font-mono mt-1 truncate" style={{ color: `rgba(var(--fg),${isLight ? 0.52 : 0.2})`, letterSpacing: '0.10em' }}>
                {recsSource.slice(0, 2).join(' / ')}{recsSource.length > 2 ? ` +${recsSource.length - 2}` : ''}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 8, scrollSnapType: 'x mandatory', WebkitOverflowScrolling: 'touch' }}>
            {recs.slice(0, 6).map(rec => (
              <div key={rec.id} style={{ flex: '0 0 calc(33.33% - 7px)', minWidth: 120, scrollSnapAlign: 'start' }}>
                {/* Square art -- matches RecordCard exactly */}
                <div className="aspect-square rounded-xl overflow-hidden mb-2 vv-art-shadow">
                  {rec.thumb
                    ? <img src={rec.thumb} alt={rec.title} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                    : <div className="w-full h-full flex items-center justify-center" style={{ background: `linear-gradient(135deg, rgba(${accentRGB},0.1), rgba(${accentRGB},0.02))` }}>
                        <VinylRecord size={24} weight="thin" className="opacity-20" />
                      </div>
                  }
                </div>
                {/* Text -- matches RecordCard exactly */}
                <div className="text-[14px] leading-snug font-display truncate" style={{ color: 'rgba(var(--fg),0.85)' }}>{rec.artist || t('common.various')}</div>
                <div className="text-[13px] truncate font-mono" style={{ color: 'rgba(var(--fg),0.5)' }}>{rec.title}</div>
                {rec.reason && (
                  <div style={{ fontSize: 10, fontStyle: 'italic', color: `rgba(${accentRGB},${isLight ? 0.85 : 0.7})`, lineHeight: 1.4, marginTop: 3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{rec.reason}</div>
                )}
                {/* Buy button: black in light mode, brand lime in dark */}
                {(rec.storeLinks?.[0]?.url || rec.buyUrl) && (
                  <div style={{ marginTop: 7, display: 'flex', justifyContent: 'center' }}>
                    <a href={rec.storeLinks?.[0]?.url || rec.buyUrl} target="_blank" rel="noopener noreferrer"
                      style={{ display: 'inline-block', padding: '5px 14px', borderRadius: 20, fontSize: 10, fontWeight: 700, fontFamily: 'monospace', background: isLight ? '#08080c' : '#C9FF00', color: isLight ? '#ffffff' : '#000', textDecoration: 'none', letterSpacing: '0.12em', textTransform: 'uppercase', transition: 'background 0.15s', whiteSpace: 'nowrap' }}
                      onMouseEnter={e => e.currentTarget.style.background = isLight ? '#1c1c22' : '#d8ff33'}
                      onMouseLeave={e => e.currentTarget.style.background = isLight ? '#08080c' : '#C9FF00'}>
                      {t('home.buy')}
                    </a>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ----- ProcessingView --------------------------------------------------------

function ProcessingView({ imageUrl, status, accentRGB, onCancel }) {
  return (
    <div className="pt-16 flex flex-col items-center">
      <div className="relative w-full max-w-[380px] aspect-square rounded-2xl overflow-hidden" style={{ boxShadow: `0 40px 80px -20px rgba(0,0,0,0.7), 0 0 0 1px rgba(var(--fg),0.07)` }}>
        {imageUrl && <img src={imageUrl} alt={t('scan.scanning')} className="w-full h-full object-cover" />}
        <div className="absolute left-0 right-0 h-[2px] pointer-events-none" style={{ background: `linear-gradient(90deg, transparent, rgba(${accentRGB},1), transparent)`, boxShadow: `0 0 24px rgba(${accentRGB},0.9)`, animation: "scanLine 2s ease-in-out infinite" }} />
        <div className="absolute inset-0 pointer-events-none" style={{ backgroundImage: `linear-gradient(rgba(var(--fg),0.025) 1px, transparent 1px), linear-gradient(90deg, rgba(var(--fg),0.025) 1px, transparent 1px)`, backgroundSize: "28px 28px" }} />
        <div className="absolute inset-0 pointer-events-none" style={{ boxShadow: `inset 0 0 60px rgba(0,0,0,0.5), inset 0 0 0 1px rgba(var(--fg),0.06)` }} />
      </div>
      <div className="mt-7 text-[14px] tracking-[0.3em] uppercase flex items-center gap-2.5 font-mono" style={{ color: `rgb(${accentRGB})` }}>
        <span className="w-1.5 h-1.5 rounded-full" style={{ background: `rgb(${accentRGB})`, animation: "pulse 1.4s ease-in-out infinite" }} />
        {status}
      </div>
      {onCancel && (
        <button onClick={onCancel} className="mt-5 inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-[14px] tracking-[0.12em] uppercase font-mono transition-all hover:opacity-80"
          style={{ border: "1px solid rgba(var(--fg),0.12)", color: "rgba(var(--fg),0.5)", background: "rgba(var(--fg),0.03)" }}>
          <X size={12} />{t('common.cancel')}
        </button>
      )}
    </div>
  );
}

// ----- ResultView ------------------------------------------------------------

// The always-present last square in an image strip: add a cover of your own.
//
// Discogs art can be missing, wrong, or a worse shot than the sleeve in your
// hands, so every strip ends with this. accept="image/*" with no capture
// attribute deliberately lets the phone offer both the camera and the library.
//
// The upload goes to the same storage bucket as cached Discogs art, so it
// syncs across devices. If storage is unreachable the resized data URL is used
// instead: the photo is never lost to a failed upload, it just stays local.
function AddCoverTile({ px = 48, userId, onAdd, label = t('cover.addOwn') }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);

  const handleFile = async (file) => {
    if (!file || busy) return;
    setBusy(true);
    try {
      const dataUrl = await resizeImage(file, 1500, 0.85);
      let url = dataUrl;
      if (userId) {
        try {
          const blob = await (await fetch(dataUrl)).blob();
          url = (await uploadUserCover(userId, blob)) || dataUrl;
        } catch { /* keep the data URL */ }
      }
      onAdd(url);
    } catch { /* unreadable image */ }
    finally { setBusy(false); }
  };

  return (
    <>
      <input ref={inputRef} type="file" accept="image/*" className="hidden"
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; handleFile(f); }} />
      <button
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        title={label}
        aria-label={label}
        className="relative shrink-0 rounded-lg flex items-center justify-center transition-all"
        style={{
          width: px, height: px,
          border: '1px dashed rgba(var(--fg),0.22)',
          background: 'rgba(var(--fg),0.03)',
          color: 'rgba(var(--fg),0.45)',
          cursor: busy ? 'wait' : 'pointer',
        }}>
        {busy
          ? <div className="animate-spin" style={{ width: 13, height: 13, borderRadius: '50%', border: '2px solid rgba(var(--fg),0.15)', borderTopColor: 'rgba(var(--fg),0.5)' }} />
          : <Camera size={px >= 48 ? 17 : 15} weight="bold" />}
      </button>
    </>
  );
}

function ResultView({ release, imageUrl, accentRGB, userId, pendingCrates, setPendingCrates, allCrates, onSave, saved, onBpmDetected, onHotToggle, onReset, onNewScan, onManual, onBackToResults, collection = [], smartCrateNames = [] }) {
  const audioRef = useRef(null);
  const [playingPreview, setPlayingPreview] = useState(null);
  const [crateInput, setCrateInput] = useState("");
  const [imgIdx, setImgIdx] = useState(0);
  const [bpmDetecting, setBpmDetecting] = useState(new Set());
  const bpmTriedRef = useRef(new Set());
  const [pendingMedia, setPendingMedia] = useState('');
  const [pendingSleeve, setPendingSleeve] = useState('');
  // Same Discogs release as a record already filed. Saving used to merge into
  // that record silently and leave it where it was first filed, so it looked
  // as if the save had failed. Now the save asks first: add it again (a second
  // copy) or don't save.
  const owned = release?.id ? collection.find(r => r.discogsId && String(r.discogsId) === String(release.id)) : null;
  const [confirmCopy, setConfirmCopy] = useState(false);
  useEffect(() => { setConfirmCopy(false); }, [release?.id]);
  // Covers the user added here, before the record exists. Passed to onSave so
  // they are stored with it rather than lost when the view unmounts.
  const [addedCovers, setAddedCovers] = useState([]);

  const releaseKey = `${release?.discogsId || release?.artist}|${release?.title}`;
  useEffect(() => {
    if (!release?.tracklist?.length) return;
    release.tracklist.forEach((track, i) => {
      if (!track.previewUrl || track.bpm != null || bpmTriedRef.current.has(track.previewUrl)) return;
      bpmTriedRef.current.add(track.previewUrl);
      setBpmDetecting(prev => new Set([...prev, i]));
      detectBPM(track.previewUrl, release.genres).then(res => {
        // Octave-ambiguous readings stay null here; the Tracks view resolves
        // them through the arbiter rather than persisting a coin flip.
        if (res?.bpm != null && res.alt == null) onBpmDetected?.(i, res.bpm);
        setBpmDetecting(prev => { const s = new Set(prev); s.delete(i); return s; });
      });
    });
  }, [releaseKey]);

  const discogsImages = release.images?.length ? release.images : (release.coverUrl ? [release.coverUrl] : []);
  // Always append the user's scanned photo so there is always at least two options
  // when a Discogs cover exists: the official artwork and their own shot.
  const baseImages = (imageUrl && discogsImages.length > 0) ? [...discogsImages, imageUrl] : discogsImages.length > 0 ? discogsImages : imageUrl ? [imageUrl] : [];
  const images = addedCovers.length ? [...baseImages, ...addedCovers] : baseImages;
  const displayImage = images[imgIdx] || imageUrl;

  // Swipe support for the main image
  const imgSwipeStartX = useRef(null);
  const onImgTouchStart = (e) => { imgSwipeStartX.current = e.touches[0].clientX; };
  const onImgTouchEnd = (e) => {
    if (imgSwipeStartX.current === null || images.length <= 1) return;
    const delta = e.changedTouches[0].clientX - imgSwipeStartX.current;
    imgSwipeStartX.current = null;
    if (delta < -40) setImgIdx(i => Math.min(i + 1, images.length - 1));
    else if (delta > 40) setImgIdx(i => Math.max(i - 1, 0));
  };

  const playPreview = (url) => {
    if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
    if (playingPreview === url) { setPlayingPreview(null); return; }
    const audio = new Audio(url);
    audio.preload = 'auto';
    audioRef.current = audio;
    audio.oncanplay = () => { if (audioRef.current === audio) audio.play().catch(() => {}); };
    setPlayingPreview(url);
    audio.onended = () => { setPlayingPreview(null); audioRef.current = null; };
  };
  useEffect(() => () => { audioRef.current?.pause(); }, []);

  const toggleCrate = (name) => setPendingCrates((prev) => prev.includes(name) ? prev.filter((c) => c !== name) : [...prev, name]);
  const addCustomCrate = () => {
    const name = crateInput.trim();
    if (!name || pendingCrates.includes(name)) return;
    setPendingCrates((prev) => [...prev, name]);
    setCrateInput("");
  };

  // Release tags: AI evocative names + Discogs genres/styles (descriptive metadata)
  const releaseTags = [
    ...(release.suggestedBoxes || []),
    ...(release.genres || []),
  ].filter((tk, i, arr) => arr.indexOf(tk) === i);

  // Suggest only the three most apt crates for this release, not every crate
  // the user owns. Smart-crate users rank against their fixed taxonomy;
  // everyone else ranks the AI per-release names plus their own custom crates.
  const usingSmartCrates = smartCrateNames.length > 0;
  const cratePool = usingSmartCrates
    ? smartCrateNames
    : [...(release.suggestedBoxes || []), ...allCrates.filter(c => !GENRE_CRATES.includes(c))];
  const suggestedCrates = rankCratesForRelease(
    cratePool.filter(c => !pendingCrates.includes(c)),
    release,
    3,
  );

  const duplicate = release && collection.find(r =>
    (release.id && r.discogsId && String(r.discogsId) === String(release.id)) ||
    normalizeKey(r.artist, r.title) === normalizeKey(release.artist || '', release.title || '')
  );

  return (
    <div className="pt-6 md:pt-10 space-y-6" style={{ animation: "fadeUp 0.6s ease-out" }}>
      {/* Duplicate warning */}
      {duplicate && !saved && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderRadius: 12, background: 'rgba(240,190,60,0.07)', border: '1px solid rgba(240,190,60,0.22)' }}>
          <span style={{ fontSize: 23, color: 'rgba(240,190,60,0.85)' }}>!</span>
          <div style={{ fontSize: 18, fontFamily: 'monospace', color: 'rgba(240,190,60,0.85)' }}>
            You already own this -- <span style={{ fontStyle: 'italic' }}>{duplicate.artist}</span> {duplicate.title}
          </div>
        </div>
      )}
      {/* Top bar */}
      <div className="flex items-center gap-2 flex-wrap">
        <button onClick={onNewScan || onReset} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[14px] tracking-[0.12em] uppercase font-mono transition-all" style={{ border: "1px solid rgba(var(--fg),0.13)", color: "rgba(var(--fg),0.55)", background: "rgba(var(--fg),0.04)" }}>
          <CaretLeft size={12} />{t('result.newScan')}
        </button>
        {/* The pressings Discogs offered a moment ago. Picking the wrong one
            is easy and used to mean searching again from scratch to get back
            a list that had already been fetched. */}
        {onBackToResults && (
          <button onClick={onBackToResults} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[14px] tracking-[0.12em] uppercase font-mono transition-all"
            style={{ border: "1px solid rgba(var(--fg),0.13)", color: "rgba(var(--fg),0.55)", background: "rgba(var(--fg),0.04)" }}>
            <CaretLeft size={12} />{t('result.back')}
          </button>
        )}
        {onManual && (
          <button onClick={onManual} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[14px] tracking-[0.12em] uppercase font-mono transition-all"
            style={release.identified
              ? { border: "1px solid rgba(var(--fg),0.10)", color: "rgba(var(--fg),0.40)", background: "rgba(var(--fg),0.03)" }
              : { border: `1px solid rgba(${accentRGB},0.35)`, color: `rgb(${accentRGB})`, background: `rgba(${accentRGB},0.12)` }}>
            <MagnifyingGlass size={12} />{release.identified ? t('result.notRight') : t('result.searchManually')}
          </button>
        )}
      </div>
      {/* Meta bar */}
      <div className="flex items-center gap-3 flex-wrap">
        <ConfidenceBadge confidence={release.confidence} identified={release.identified} accentRGB={accentRGB} />
        {release.source && release.source !== "vision" && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] tracking-[0.2em] uppercase font-mono text-white/35" style={{ border: "1px solid rgba(var(--fg),0.07)" }}>
            {release.source === "discogs+spotify" ? "Discogs + Spotify" : "Discogs"}
          </div>
        )}
        {release.notes && <div className="text-[14px] text-white/40 font-mono">{release.notes}</div>}
      </div>

      {/* Cover + details. grid-cols-1 on mobile is load-bearing: with no
          explicit template the auto track sizes to its items' max-content
          (the image strip contributes its full unscrolled width), overflowing
          the viewport on image-rich scans -- same fix as the detail modal. */}
      <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] gap-6 md:gap-10">
        {/* Image gallery */}
        <div className="relative min-w-0">
          <div className="relative w-full md:w-[300px] lg:w-[360px] aspect-square rounded-2xl overflow-hidden" style={{ boxShadow: `0 3px 8px rgba(0,0,0,0.22), 0 26px 60px -8px rgba(${accentRGB},0.42), 0 0 0 1px rgba(var(--fg),0.07)` }} onTouchStart={onImgTouchStart} onTouchEnd={onImgTouchEnd}>
            {displayImage ? (
              <img src={displayImage} alt={release.title} className="w-full h-full object-cover transition-opacity duration-300" onError={(e) => { if (imageUrl && e.target.src !== imageUrl) e.target.src = imageUrl; }} />
            ) : (
              <div className="w-full h-full flex items-center justify-center" style={{ background: `linear-gradient(135deg, rgba(${accentRGB},0.1), rgba(${accentRGB},0.02))` }}>
                <VinylRecord size={48} weight="thin" className="opacity-20" />
              </div>
            )}
            <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(135deg, rgba(var(--fg),0.06), transparent 40%)" }} />
          </div>

          {/* Image strip. Always rendered, even with no artwork at all, because
              the add-your-own tile lives at the end of it. */}
          <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
            {images.map((src, i) => (
                <button key={i} onClick={() => setImgIdx(i)} className="relative shrink-0 w-12 h-12 rounded-lg overflow-hidden transition-all"
                  style={{ opacity: imgIdx === i ? 1 : 0.45, border: imgIdx === i ? "1px solid rgba(120,220,140,0.70)" : "1px solid rgba(var(--fg),0.08)", boxShadow: imgIdx === i ? "0 0 10px -2px rgba(120,220,140,0.45)" : "none" }}>
                  <img src={src} alt="" className="w-full h-full object-cover" />
                  {imgIdx === i && (
                    <div className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full flex items-center justify-center" style={{ background: "rgba(60,190,90,0.95)", border: "1px solid rgba(var(--fg),0.30)" }}>
                      <Check size={9} weight="bold" style={{ color: "#fff" }} />
                    </div>
                  )}
              </button>
            ))}
            <AddCoverTile px={48} userId={userId} onAdd={(url) => {
              setAddedCovers(prev => [...prev, url]);
              setImgIdx(images.length); // select the one just added
            }} />
          </div>

          <div className="absolute -inset-10 -z-10 blur-3xl opacity-40 pointer-events-none" style={{ background: `radial-gradient(circle, rgba(${accentRGB},0.5), transparent 60%)` }} />
        </div>

        {/* Info */}
        <div className="flex flex-col justify-center">
          <div className="text-[13px] tracking-[0.3em] uppercase text-white/35 mb-3 font-mono">
            {[release.format, release.year, release.country].filter(Boolean).join(" · ")}
          </div>
          <h1 className="text-3xl md:text-5xl leading-[1.02] mb-1.5 font-display tracking-tight">
            <span className="italic">{release.artist}</span>
          </h1>
          <h2 className="text-2xl md:text-3xl leading-tight mb-5 text-white/55 font-display">
            {release.title}
          </h2>
          <div className="flex flex-wrap gap-2 mb-5">
            {release.label && <Pill label={t('rec.label')} value={release.label} />}
            {release.catalogNumber && <Pill label={t('rec.cat')} value={release.catalogNumber} mono />}
          </div>
        </div>
      </div>

      {/* Tags — descriptive metadata, not organisational */}
      {releaseTags.length > 0 && (
        <GlassSection title={t('result.tags')} subtitle={t('result.tagsSub')} accentRGB={accentRGB} icon={<Sparkle size={13} weight="fill" style={{ color: `rgb(${accentRGB})` }} />}>
          <TagCloud tags={releaseTags} genres={release.genres || []} accentRGB={accentRGB} />
        </GlassSection>
      )}

      {/* Crate assignment */}
      <GlassSection title={t('result.file')} subtitle={t('result.fileSub')} accentRGB={accentRGB}>
        <div className="space-y-3">
          {/* Selected crates */}
          {pendingCrates.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {pendingCrates.map((name) => (
                <button key={name} onClick={() => toggleCrate(name)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[14px] font-mono transition-all" style={{ background: "rgba(var(--fg),0.09)", border: "1px solid rgba(var(--fg),0.22)", color: "rgba(var(--fg),0.85)" }}>
                  <Check size={11} weight="bold" />{name}<X size={10} className="opacity-50 ml-0.5" />
                </button>
              ))}
            </div>
          )}

          {/* Crate suggestions: only the three most apt for this release */}
          {suggestedCrates.length > 0 && (
            <div>
              <div className="text-[11px] tracking-[0.25em] uppercase font-mono mb-1.5" style={{ color: 'rgba(var(--fg),0.28)' }}>{usingSmartCrates ? t('result.yourCrates') : t('result.suggested')}</div>
              <div className="flex flex-wrap gap-1.5">
                {suggestedCrates.map((name) => (
                  <button key={name} onClick={() => toggleCrate(name)} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[13px] font-mono transition-all hover:border-white/20 hover:text-white/55" style={{ background: "transparent", border: "1px solid rgba(var(--fg),0.10)", color: "rgba(var(--fg),0.38)" }}>
                    <Plus size={9} />{name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            <input value={crateInput} onChange={(e) => setCrateInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addCustomCrate()} placeholder={t('result.customCrate')} className="flex-1 rounded-full px-4 py-2 text-[15px] font-mono text-white/60 placeholder-white/20 outline-none" style={{ background: "rgba(var(--fg),0.04)", border: "1px solid rgba(var(--fg),0.09)" }} />
            <button onClick={addCustomCrate} className="px-4 py-2 rounded-full text-[14px] font-mono transition-all hover:text-white/70" style={{ border: "1px solid rgba(var(--fg),0.10)", color: "rgba(var(--fg),0.40)", background: "transparent" }}>{t('common.add')}</button>
          </div>

          {/* Grade before saving */}
          {!saved && (
            <div className="flex items-center gap-4 py-1">
              <span style={{ fontSize: 14, fontFamily: 'monospace', letterSpacing: '0.22em', textTransform: 'uppercase', color: 'rgba(var(--fg),0.25)' }}>{t('result.grade')}</span>
              <ConditionSelect icon={<Mountains size={16} />} value={pendingMedia} onChange={setPendingMedia} />
              <ConditionSelect icon={<ImageSquare size={16} />} value={pendingSleeve} onChange={setPendingSleeve} />
            </div>
          )}

          {!saved && confirmCopy && (
            <div data-already-owned role="alertdialog" aria-label={t('result.alreadyOwned')} className="rounded-xl px-4 py-3 space-y-3" style={{ border: '1px solid rgba(var(--fg),0.18)', background: 'rgba(var(--fg),0.04)' }}>
              <p className="text-[14px] font-mono leading-snug" style={{ color: 'rgba(var(--fg),0.8)' }}>{t('result.alreadyOwned')}</p>
              <div className="flex gap-2">
                <button onClick={() => { setConfirmCopy(false); onSave(images[imgIdx] || imageUrl, { mediaCondition: pendingMedia, sleeveCondition: pendingSleeve }, addedCovers, { asCopy: true }); }}
                  className="flex-1 py-2.5 rounded-xl text-[13px] tracking-[0.16em] uppercase font-mono vv-save-btn">{t('common.yes')}</button>
                <button onClick={() => setConfirmCopy(false)}
                  className="flex-1 py-2.5 rounded-xl text-[13px] tracking-[0.16em] uppercase font-mono" style={{ border: '1px solid rgba(var(--fg),0.18)', color: 'rgba(var(--fg),0.7)' }}>{t('common.no')}</button>
              </div>
            </div>
          )}

          {!(confirmCopy && !saved) && <button onClick={() => saved ? onReset() : owned ? setConfirmCopy(true) : onSave(images[imgIdx] || imageUrl, { mediaCondition: pendingMedia, sleeveCondition: pendingSleeve }, addedCovers)}
            className={`w-full py-3 rounded-xl text-[15px] tracking-[0.2em] uppercase font-mono transition-all${saved ? '' : ' vv-save-btn'}`}
            style={saved
              ? { background: "rgba(100,210,120,0.18)", border: "1px solid rgba(100,210,120,0.50)", color: "rgb(140,230,160)", boxShadow: "0 0 24px -8px rgba(100,210,120,0.4)" }
              : undefined}>
            {saved
              ? <span className="flex items-center justify-center gap-2"><Check size={14} weight="bold" />{t('result.saved')}</span>
              : t('result.save')}
          </button>}
        </div>
      </GlassSection>

      {/* Tracklist */}
      {release.tracklist && release.tracklist.length > 0 && (
        <GlassSection title={t('rec.tracklist')} subtitle={t('rec.tracksN', { count: release.tracklist.length })} accentRGB={accentRGB}>
          <div className="space-y-0.5">
            {release.tracklist.map((track, i) => (
              <TrackRow key={i} track={track} index={i} accentRGB={accentRGB} playingPreview={playingPreview} onPlay={playPreview} bpmLoading={bpmDetecting.has(i)} onHotToggle={onHotToggle} />
            ))}
          </div>
        </GlassSection>
      )}
    </div>
  );
}

// ----- CollectionView --------------------------------------------------------

// ----- Crate colour system ---------------------------------------------------

// Ten crate colours. The original five ran cool (violet through blue to
// cyan) plus the brand acid, which left the warm half of the wheel empty and
// made two crates of similar mood hard to tell apart. The second five fill
// that gap at a matching saturation so the set still reads as one family, and
// every one of them takes black type under the contrast test used by the
// filled lozenges, so the whole palette stays legible.
const CRATE_PALETTE = [
  { id: 'purple',  hex: '#5B21D4', rgb: '91,33,212'   },
  { id: 'violet',  hex: '#AC90E2', rgb: '172,144,226' },
  { id: 'cyan',    hex: '#60EDD6', rgb: '96,237,214'  },
  { id: 'blue',    hex: '#3498EF', rgb: '52,152,239'  },
  { id: 'lime',    hex: '#C9FF00', rgb: '201,255,0'   },
  { id: 'emerald', hex: '#17C08A', rgb: '23,192,138'  },
  { id: 'amber',   hex: '#FFB020', rgb: '255,176,32'  },
  { id: 'coral',   hex: '#FF5C4D', rgb: '255,92,77'   },
  { id: 'magenta', hex: '#F0409C', rgb: '240,64,156'  },
  { id: 'slate',   hex: '#7B8FA8', rgb: '123,143,168' },
];

// Palette RGB strings for use in rgba() — matches CRATE_PALETTE order
const PALETTE_RGB = CRATE_PALETTE.map(c => c.rgb);

// ---- Crate colour helpers ---------------------------------------------------
// Used where a crate colour becomes a filled surface rather than an accent, so
// whatever sits on top has to stay legible against it.

function hexToRgb(hex) {
  const h = String(hex || '').replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  const n = parseInt(full, 16);
  return Number.isNaN(n) ? null : { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

// Ink or paper, whichever the eye can actually read on this colour. Most of the
// palette takes black; the deep purple does not, and guessing would leave that
// one crate unreadable.
function contrastInk(hex) {
  const c = hexToRgb(hex);
  if (!c) return '#08080c';
  const lin = (v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
  const L = 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const onBlack = (L + 0.05) / 0.05;
  const onWhite = 1.05 / (L + 0.05);
  return onBlack >= onWhite ? '#08080c' : '#ffffff';
}

// Same hue, a shade deeper, for the far end of the gradient.
function shade(hex, amount = 0.18) {
  const c = hexToRgb(hex);
  if (!c) return hex;
  const f = (v) => Math.max(0, Math.round(v * (1 - amount)));
  return `rgb(${f(c.r)}, ${f(c.g)}, ${f(c.b)})`;
}

function pillGlassStyle(col, extraStyle = {}) {
  return {
    background: `linear-gradient(135deg, ${col}d8 0%, ${col}88 100%)`,
    border: `1px solid ${col}90`,
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    boxShadow: `inset 0 1.5px 0 rgba(255,255,255,0.38), inset 0 -1px 0 rgba(0,0,0,0.10), 0 4px 16px ${col}45`,
    color: 'rgba(var(--fg),0.95)',
    ...extraStyle,
  };
}

function loadCrateColors() {
  try { return JSON.parse(localStorage.getItem('vinylvault_crate_colors') || '{}'); }
  catch { return {}; }
}

function RotatingCube({ color, size = 9 }) {
  const c = color || 'rgba(var(--fg),0.4)';
  const half = size / 2;
  const face = {
    position: 'absolute', width: size, height: size,
    background: `${c}14`, border: `1px solid ${c}`,
    top: 0, left: 0, boxSizing: 'border-box',
  };
  return (
    <div style={{ width: size, height: size, perspective: size * 5, flexShrink: 0 }}>
      <div className="crate-cube" style={{ width: size, height: size, position: 'relative', transformStyle: 'preserve-3d' }}>
        <div style={{ ...face, transform: `translateZ(${half}px)` }} />
        <div style={{ ...face, transform: `rotateY(180deg) translateZ(${half}px)` }} />
        <div style={{ ...face, transform: `rotateY(90deg) translateZ(${half}px)` }} />
        <div style={{ ...face, transform: `rotateY(-90deg) translateZ(${half}px)` }} />
        <div style={{ ...face, transform: `rotateX(-90deg) translateZ(${half}px)` }} />
        <div style={{ ...face, transform: `rotateX(90deg) translateZ(${half}px)` }} />
      </div>
    </div>
  );
}

// ----- CollectionView --------------------------------------------------------

// Record-shop filing rule: a leading "The " is silent when sorting artist
// names, so The Beatles files under B and The Cure under C.
const artistSortKey = (v) => String(v || '').replace(/^the\s+/i, '');

function CollectionView({ collection, syncedIds, accentRGB, accessToken, userId, onRemove, onUpdate, onRenameCrate, onDeleteCrate, onDownloadCSV, labelSelectMode, selectedForLabels, showBatchLabelModal, onToggleLabelSelect, onEnterLabelMode, onExitLabelMode, onShowBatchLabelModal, smartCrateNames = [], smartCrateMeta = [], onSmartCratesApplied, profile, onUpdatePreferences, canSmartCrates = true, onUpsell }) {
  const [collectionMode, setCollectionMode] = useState("stacks"); // stacks | explore
  // Carousel vs grid is a personal preference: remember the last choice so
  // the collection reopens the way the user left it.
  const [viewMode, setViewMode] = useState(() => {
    try {
      const stored = localStorage.getItem('vv_view_mode');
      return stored === 'grid' || stored === 'list' ? stored : 'carousel';
    } catch { return 'carousel'; }
  });
  useEffect(() => {
    try { localStorage.setItem('vv_view_mode', viewMode); } catch { /* storage unavailable */ }
  }, [viewMode]);
  const [search, setSearch] = useState("");
  const [filterCrate, setFilterCrate] = useState(null);
  // A genre or decade tapped on the Stats tab, browsed here like a crate.
  // Owned by this view, which unmounts when you navigate away, so the
  // collection is always whole when you come back to it.
  const [focus, setFocus] = useState(null);
  const [crateMenuOpen, setCrateMenuOpen] = useState(false);
  // Sort choice is a personal preference like the view mode: remember it so the
  // collection comes back the way the user left it.
  const [sortBy, setSortBy] = useState(() => {
    try {
      const v = localStorage.getItem('vv_sort_by');
      return ['added', 'artist', 'title', 'label'].includes(v) ? v : 'added';
    } catch { return 'added'; }
  });
  useEffect(() => {
    try { localStorage.setItem('vv_sort_by', sortBy); } catch { /* storage unavailable */ }
  }, [sortBy]);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [carouselIdx, setCarouselIdx] = useState(0);
  // Grid renders in pages of GRID_PAGE; an IntersectionObserver sentinel grows
  // the limit as you scroll so large collections don't mount thousands of nodes.
  const [gridLimit, setGridLimit] = useState(GRID_PAGE);
  const gridSentinelRef = useRef(null);
  const [detailRecordId, setDetailRecordId] = useState(null);
  const detailRecord = detailRecordId ? collection.find(r => r.id === detailRecordId) || null : null;
  const [crateColors, setCrateColorsState] = useState(loadCrateColors);
  const cloudSyncedRef = useRef(false);
  const colorSaveTimerRef = useRef(null);

  // One-time sync: when the profile first loads, merge cloud colours in (cloud wins).
  useEffect(() => {
    if (cloudSyncedRef.current) return;
    const cloudColors = profile?.preferences?.crate_colors;
    if (!cloudColors || Object.keys(cloudColors).length === 0) return;
    cloudSyncedRef.current = true;
    setCrateColorsState(prev => {
      const merged = { ...prev, ...cloudColors };
      safeSetItem(localStorage, 'vinylvault_crate_colors', JSON.stringify(merged));
      return merged;
    });
  }, [profile]);

  const setCrateColor = (name, hex) => {
    // The write and the cloud save happen OUTSIDE the state updater. A state
    // updater must be pure: when this ran inside it and localStorage was full,
    // the QuotaExceededError surfaced during the update and took the whole app
    // down with the crash screen instead of just failing to save a colour.
    const next = { ...crateColors };
    if (hex) next[name] = hex; else delete next[name];
    setCrateColorsState(next);
    if (!safeSetItem(localStorage, 'vinylvault_crate_colors', JSON.stringify(next))) {
      console.warn('[crate colours] local storage is full; the colour is saved to your account instead.');
    }
    // Debounce cloud save by 1 s so rapid palette changes don't spam Supabase.
    if (onUpdatePreferences) {
      clearTimeout(colorSaveTimerRef.current);
      colorSaveTimerRef.current = setTimeout(() => {
        onUpdatePreferences({ crate_colors: next });
      }, 1000);
    }
  };

  // Only user-created crates — tags and genres stay out of this list
  const allCrates = [...new Set(collection.flatMap((r) => r.crates || []))].sort();

  const crateCounts = useMemo(() => {
    const counts = {};
    for (const r of collection) {
      for (const c of (r.crates || [])) counts[c] = (counts[c] || 0) + 1;
    }
    return counts;
  }, [collection]);

  const filtered = useMemo(() => collection.filter((r) => {
    const q = search.toLowerCase();
    const matchSearch = !q
      || r.artist.toLowerCase().includes(q)
      || r.title.toLowerCase().includes(q)
      || (r.label || "").toLowerCase().includes(q)
      || (r.catalogNumber || "").toLowerCase().includes(q)
      || (r.tags || []).some((tk) => tk.toLowerCase().includes(q));
    const matchCrate = !filterCrate || (r.crates || []).includes(filterCrate);
    // A genre or decade opened from the stats page, treated like a crate.
    return matchSearch && matchCrate && matchesFocus(r, focus);
  }), [collection, search, filterCrate, focus]);

  const sortedFiltered = useMemo(() => {
    if (sortBy === 'added') return filtered;
    const col = sortBy === 'artist' ? 'artist' : sortBy === 'title' ? 'title' : 'label';
    const keyOf = (r) => col === 'artist' ? artistSortKey(r[col]) : (r[col] || '');
    return [...filtered].sort((a, b) => keyOf(a).localeCompare(keyOf(b)));
  }, [filtered, sortBy]);

  useEffect(() => { setCarouselIdx(0); setGridLimit(GRID_PAGE); }, [search, filterCrate, sortBy, focus]);

  useEffect(() => {
    const el = gridSentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) setGridLimit((l) => l + GRID_PAGE);
    }, { rootMargin: '600px' });
    obs.observe(el);
    return () => obs.disconnect();
  }, [viewMode, gridLimit, filtered.length]);

  const goNext = useCallback(() => setCarouselIdx((i) => Math.min(i + 1, filtered.length - 1)), [filtered.length]);
  const goPrev = useCallback(() => setCarouselIdx((i) => Math.max(i - 1, 0)), []);

  useEffect(() => {
    const handler = (e) => {
      if (collectionMode !== "stacks" || viewMode !== "carousel" || detailRecord) return;
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [collectionMode, viewMode, detailRecord, goNext, goPrev]);

  if (collection.length === 0) {
    return (
      <div className="pt-20 flex flex-col items-center text-center max-w-sm mx-auto">
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-6" style={glassSubtle()}>
          <VinylRecord size={28} weight="thin" className="opacity-25" />
        </div>
        <h2 className="text-2xl mb-2 font-display">{t('coll.emptyA')} <span className="italic">{t('coll.emptyB')}</span>{t('coll.emptyC')}</h2>
        <p className="text-white/35 text-sm leading-relaxed">{t('coll.emptyBody')}</p>
      </div>
    );
  }

  return (
    <div className="pt-6 md:pt-10">
      {/* Mode toggle: Stacks vs Explore */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div className="flex items-center rounded-full p-0.5" style={{ background: "rgba(var(--fg),0.04)", border: "1px solid rgba(var(--fg),0.08)" }}>
          {[{ id: "stacks", label: t('nav.collection') }, { id: "crates", label: t('coll.crates') }, { id: "stats", label: t('coll.stats') }].map(({ id, label }) => (
            <button key={id} onClick={() => setCollectionMode(id)} className="px-4 py-1.5 rounded-full text-[11px] tracking-[0.12em] uppercase font-mono transition-all"
              style={collectionMode === id
                ? { background: "rgba(var(--fg),0.10)", color: "rgba(var(--fg),0.85)", boxShadow: "0 1px 0 rgba(var(--fg),0.08)" }
                : { background: "transparent", color: "rgba(var(--fg),0.50)" }}>
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[11px] tracking-[0.15em] uppercase font-mono" style={{ color: 'rgba(var(--fg),0.28)' }}>
            {t('coll.recs', { count: collectionMode === 'stacks' ? filtered.length : collection.length })}
          </span>
          {collectionMode === 'stacks' && labelSelectMode && (
            <>
              <span className="text-[14px] font-mono text-white/40">{t('coll.selected', { count: selectedForLabels.size })}</span>
              <button
                onClick={() => onShowBatchLabelModal(true)}
                disabled={selectedForLabels.size === 0}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[14px] font-mono transition-all"
                style={{ border: `1px solid rgba(${accentRGB},${selectedForLabels.size > 0 ? '0.4' : '0.12'})`, color: selectedForLabels.size > 0 ? `rgb(${accentRGB})` : 'rgba(var(--fg),0.2)', background: selectedForLabels.size > 0 ? `rgba(${accentRGB},0.12)` : 'transparent', cursor: selectedForLabels.size === 0 ? 'not-allowed' : 'pointer' }}>
                <Printer size={12} />{t('coll.previewLabels')}
              </button>
              <button onClick={onExitLabelMode} className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[14px] font-mono transition-all" style={{ border: "1px solid rgba(var(--fg),0.08)", color: "rgba(var(--fg),0.38)", background: "transparent" }}>
                {t('common.cancel')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* CRATES MODE */}
      {collectionMode === "crates" && (
        <CratesTabView collection={collection} allCrates={allCrates} onUpdate={onUpdate} onRename={onRenameCrate} onDelete={onDeleteCrate} crateColors={crateColors} onSetColor={setCrateColor} onSmartCratesApplied={onSmartCratesApplied} smartCrateNames={smartCrateNames} smartCrateMeta={smartCrateMeta} onOpenCrate={(crate) => { setFilterCrate(crate); setCrateMenuOpen(false); setCollectionMode("stacks"); }} canSmartCrates={canSmartCrates} onUpsell={onUpsell} />
      )}

      {/* STATS MODE */}
      {/* The stats are computed over the whole collection, so opening one
          clears the other filters. Landing a bar that reads 42 on top of an
          active crate filter or search box would show fewer records than the
          number just tapped, with nothing on screen to explain the gap. */}
      {collectionMode === "stats" && (
        <StatsView collection={collection} accentRGB={accentRGB}
          onExplore={(f) => { setFocus(f); setFilterCrate(null); setSearch(''); setCollectionMode('stacks'); }}
          onOpenCrate={(name) => { setFilterCrate(name); setFocus(null); setSearch(''); setCollectionMode('stacks'); }} />
      )}

      {/* STACKS MODE */}
      {collectionMode === "stacks" && (
        <>
          {/* Search + layout controls */}
          <div className="flex flex-wrap items-center gap-2.5 mb-4">
            <div className="flex-1 min-w-[180px]">
              <PredictiveSearch value={search} onChange={setSearch} collection={collection} accentRGB={accentRGB} />
            </div>
            <div className="flex items-center rounded-full overflow-hidden" style={{ border: "1px solid rgba(var(--fg),0.08)" }}>
              {[{ id: "carousel", Icon: Stack }, { id: "grid", Icon: GridNine }, { id: "list", Icon: Rows }].map(({ id, Icon }) => (
                <button key={id} onClick={() => setViewMode(id)} className="px-3 py-2 transition-all" style={{ background: viewMode === id ? "rgba(var(--fg),0.09)" : "transparent", color: viewMode === id ? "rgba(var(--fg),0.85)" : "rgba(var(--fg),0.50)" }}>
                  <Icon size={14} />
                </button>
              ))}
            </div>
          </div>

          {/* Sort + crate filter row */}
          <div className="flex items-center gap-3 mb-4 flex-wrap">

            {/* Sort dropdown */}
            <div className="relative">
              <button
                onClick={() => setSortMenuOpen(o => !o)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-[11px] tracking-[0.12em] uppercase font-mono transition-all"
                style={{ background: sortBy !== 'added' ? 'rgba(var(--fg),0.07)' : 'rgba(var(--fg),0.025)', border: '1px solid rgba(var(--fg),0.08)', color: sortBy !== 'added' ? 'rgba(var(--fg),0.75)' : 'rgba(var(--fg),0.50)' }}>
                <ArrowsDownUp size={13} className="opacity-70" />
                <span>{sortBy === 'added' ? t('sort.sort') : { artist: t('sort.artist'), title: t('sort.title'), label: t('rec.label') }[sortBy]}</span>
                <CaretDown size={11} className="opacity-50" style={{ transform: sortMenuOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s' }} />
              </button>
              {sortMenuOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setSortMenuOpen(false)} />
                  <div className="absolute left-0 mt-1.5 z-30 rounded-2xl overflow-hidden py-1.5" style={{ minWidth: 190, background: 'rgba(var(--bg),0.97)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)', border: '1px solid rgba(var(--fg),0.12)', boxShadow: '0 24px 60px -12px rgba(0,0,0,0.4)' }}>
                    {[['added', t('sort.added')], ['artist', t('sort.artistAZ')], ['title', t('sort.titleAZ')], ['label', t('sort.labelAZ')]].map(([key, label]) => (
                      <button key={key} onClick={() => { setSortBy(key); setSortMenuOpen(false); }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left transition-all"
                        style={{ background: sortBy === key ? 'rgba(var(--fg),0.07)' : 'transparent' }}
                        onMouseEnter={e => { if (sortBy !== key) e.currentTarget.style.background = 'rgba(var(--fg),0.04)'; }}
                        onMouseLeave={e => { if (sortBy !== key) e.currentTarget.style.background = 'transparent'; }}>
                        <span className="flex-1 text-[12px] tracking-[0.1em] uppercase font-mono" style={{ color: sortBy === key ? 'rgba(var(--fg),0.92)' : 'rgba(var(--fg),0.62)' }}>{label}</span>
                        {sortBy === key && <Check size={11} weight="bold" style={{ color: 'rgba(var(--fg),0.7)' }} />}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Focus pill: a genre or decade opened from the stats page. Same
                shape as the crate pill, because it is the same idea, and
                dismissible in the same way. */}
            {focus && (
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] tracking-[0.12em] uppercase font-mono"
                  style={{ background: `rgba(${accentRGB},0.15)`, border: `1px solid rgba(${accentRGB},0.32)`, color: 'rgba(var(--fg),0.90)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', boxShadow: `0 4px 16px rgba(${accentRGB},0.20)` }}>
                  <ChartBar size={11} />
                  {focusLabel(focus)}
                  <span style={{ minWidth: 14, height: 14, borderRadius: '50%', background: 'rgba(0,0,0,0.22)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, lineHeight: 1 }}>{filtered.length}</span>
                </span>
                <button onClick={() => setFocus(null)} title={t('coll.showAll')}
                  className="flex items-center justify-center w-6 h-6 rounded-full transition-all"
                  style={{ background: 'rgba(var(--fg),0.05)', border: '1px solid rgba(var(--fg),0.10)', color: 'rgba(var(--fg),0.40)' }}
                  onMouseEnter={e => e.currentTarget.style.color = 'rgba(var(--fg),0.80)'}
                  onMouseLeave={e => e.currentTarget.style.color = 'rgba(var(--fg),0.40)'}>
                  <X size={10} />
                </button>
              </div>
            )}

            {/* Crate filter -- dropdown picker (scales to any number of crates) */}
            {allCrates.length > 0 && (
            <div className="relative">
              {filterCrate ? (
                /* Active state: glassmorphic pill that re-opens the menu on tap */
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCrateMenuOpen(o => !o)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] tracking-[0.12em] uppercase font-mono transition-all"
                    style={crateColors[filterCrate]
                      ? pillGlassStyle(crateColors[filterCrate])
                      : { background: `rgba(${accentRGB},0.15)`, border: `1px solid rgba(${accentRGB},0.32)`, color: 'rgba(var(--fg),0.90)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', boxShadow: `0 4px 16px rgba(${accentRGB},0.20)` }}>
                    {filterCrate}
                    {(crateCounts[filterCrate] || 0) > 0 && (
                      <span style={{ minWidth: 14, height: 14, borderRadius: '50%', background: 'rgba(0,0,0,0.22)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, lineHeight: 1 }}>{crateCounts[filterCrate]}</span>
                    )}
                  </button>
                  <button onClick={() => { setFilterCrate(null); setCrateMenuOpen(false); }} className="flex items-center justify-center w-6 h-6 rounded-full transition-all" style={{ background: 'rgba(var(--fg),0.05)', border: '1px solid rgba(var(--fg),0.10)', color: 'rgba(var(--fg),0.40)' }} onMouseEnter={e => e.currentTarget.style.color='rgba(var(--fg),0.80)'} onMouseLeave={e => e.currentTarget.style.color='rgba(var(--fg),0.40)'}><X size={10} /></button>
                </div>
              ) : (
                /* Idle state: compact trigger */
                <button onClick={() => setCrateMenuOpen(o => !o)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-[11px] tracking-[0.12em] uppercase font-mono transition-all"
                  style={{ background: 'rgba(var(--fg),0.025)', border: '1px solid rgba(var(--fg),0.08)', color: 'rgba(var(--fg),0.50)' }}>
                  <Stack size={13} className="opacity-60" />
                  <span>{t('coll.filterCrate')}</span>
                  <CaretDown size={11} className="opacity-50" style={{ transform: crateMenuOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s' }} />
                </button>
              )}

              {crateMenuOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setCrateMenuOpen(false)} />
                  <div className="absolute left-0 mt-1.5 z-30 rounded-2xl overflow-hidden py-1.5 max-h-[320px] overflow-y-auto" style={{ minWidth: 220, background: 'rgba(var(--bg),0.97)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)', border: '1px solid rgba(var(--fg),0.12)', boxShadow: '0 24px 60px -12px rgba(0,0,0,0.4)' }}>
                    {allCrates.map((c) => {
                      const active = filterCrate === c;
                      return (
                        <button key={c} onClick={() => { setFilterCrate(active ? null : c); setCrateMenuOpen(false); }}
                          className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left transition-all"
                          style={{ background: active ? 'rgba(var(--fg),0.07)' : 'transparent' }}
                          onMouseEnter={e => { if (!active) e.currentTarget.style.background = 'rgba(var(--fg),0.04)'; }}
                          onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent'; }}>
                          <span style={{ width: 9, height: 9, borderRadius: '50%', flexShrink: 0, background: crateColors[c] || 'rgba(var(--fg),0.28)' }} />
                          <span className="flex-1 truncate text-[12px] tracking-[0.1em] uppercase font-mono" style={{ color: active ? 'rgba(var(--fg),0.92)' : 'rgba(var(--fg),0.62)' }}>{c}</span>
                          {active && <Check size={11} weight="bold" style={{ color: 'rgba(var(--fg),0.7)' }} />}
                          <span className="text-[11px] font-mono" style={{ color: 'rgba(var(--fg),0.30)' }}>{crateCounts[c] || 0}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          </div>{/* end sort+filter row */}

          {sortedFiltered.length === 0 && <div className="text-center py-16 text-white/40 text-sm font-mono">{t('coll.noMatch')}</div>}

          {viewMode === "carousel" && sortedFiltered.length > 0 && (
            <VinylCarousel records={sortedFiltered} index={carouselIdx} onIndexChange={setCarouselIdx} onPrev={goPrev} onNext={goNext} onSelect={(r) => setDetailRecordId(r.id)} onRemove={onRemove} accentRGB={accentRGB} crateColors={crateColors} selectMode={labelSelectMode} selectedIds={selectedForLabels} onToggleSelect={onToggleLabelSelect} onUpdate={onUpdate} allCrates={allCrates} smartCrateNames={smartCrateNames} crateCounts={crateCounts} />
          )}
          {viewMode === "list" && sortedFiltered.length > 0 && (
            <RecordListView records={sortedFiltered} onSelect={(r) => setDetailRecordId(r.id)} onDownloadCSV={onDownloadCSV} accentRGB={accentRGB} />
          )}
          {viewMode === "grid" && sortedFiltered.length > 0 && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {sortedFiltered.slice(0, gridLimit).map((record) => (
                  <RecordCard
                    key={record.id}
                    record={record}
                    onSelect={labelSelectMode ? null : () => setDetailRecordId(record.id)}
                    onRemove={labelSelectMode ? null : () => onRemove(record.id)}
                    accentRGB={accentRGB}
                    selectMode={labelSelectMode}
                    selected={selectedForLabels.has(record.id)}
                    onToggleSelect={() => onToggleLabelSelect(record.id)}
                    localOnly={syncedIds !== null && !syncedIds.has(record.id)}
                  />
                ))}
              </div>
              {sortedFiltered.length > gridLimit && <div ref={gridSentinelRef} style={{ height: 1 }} />}
            </>
          )}
        </>
      )}

      {detailRecord && <RecordDetailModal record={detailRecord} collection={collection} onClose={() => setDetailRecordId(null)} onRemove={() => { onRemove(detailRecord.id); setDetailRecordId(null); }} onUpdate={onUpdate} accentRGB={accentRGB} accessToken={accessToken} userId={userId} crateColors={crateColors} allCrates={allCrates} smartCrateNames={smartCrateNames} crateCounts={crateCounts} />}
      {showBatchLabelModal && (
        <BatchLabelModal
          records={filtered.filter(r => selectedForLabels.has(r.id))}
          accentRGB={accentRGB}
          onClose={() => onShowBatchLabelModal(false)}
        />
      )}
    </div>
  );
}

// ----- RecordListView --------------------------------------------------------

// Text table of the collection: sortable by clicking any column header, with
// a CSV export at the top. Search/crate filters from the toolbar above apply
// (records arrive pre-filtered); header sorting overrides the incoming order.
const LIST_COLS = [
  { key: 'artist', label: 'sort.artist' },
  { key: 'title', label: 'list.release' },
  { key: 'catalogNumber', label: 'list.catNo' },
  { key: 'country', label: 'list.country' },
  { key: 'year', label: 'list.year' },
  { key: 'label', label: 'rec.label' },
];

function RecordListView({ records, onSelect, onDownloadCSV, accentRGB }) {
  const [sort, setSort] = useState({ key: null, dir: 1 });

  const sorted = useMemo(() => {
    if (!sort.key) return records;
    const { key, dir } = sort;
    return [...records].sort((a, b) => {
      const av = a[key], bv = b[key];
      // Blanks always sink to the bottom regardless of direction.
      if (av == null || av === '') return bv == null || bv === '' ? 0 : 1;
      if (bv == null || bv === '') return -1;
      if (key === 'year') return (Number(av) - Number(bv)) * dir;
      const as = key === 'artist' ? artistSortKey(av) : String(av);
      const bs = key === 'artist' ? artistSortKey(bv) : String(bv);
      return as.localeCompare(bs, undefined, { sensitivity: 'base' }) * dir;
    });
  }, [records, sort]);

  const toggleSort = (key) => {
    setSort(prev => prev.key === key ? { key, dir: -prev.dir } : { key, dir: 1 });
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <span className="text-[12px] font-mono" style={{ color: 'rgba(var(--fg),0.35)' }}>
          {sorted.length} record{sorted.length === 1 ? '' : 's'}
        </span>
        <button onClick={onDownloadCSV}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-[11px] tracking-[0.12em] uppercase font-mono transition-all hover:opacity-80"
          style={{ background: 'rgba(var(--fg),0.05)', border: '1px solid rgba(var(--fg),0.1)', color: 'rgba(var(--fg),0.65)' }}>
          <DownloadSimple size={13} />{t('list.export')}
        </button>
      </div>
      <div className="rounded-2xl" style={{ border: '1px solid rgba(var(--fg),0.08)', overflowX: 'auto' }}>
        <table className="w-full" style={{ minWidth: 640, borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid rgba(var(--fg),0.1)' }}>
              <th style={{ width: 44 }} />
              {LIST_COLS.map(({ key, label }) => (
                <th key={key} className="text-left px-3 py-2.5">
                  <button onClick={() => toggleSort(key)}
                    className="inline-flex items-center gap-1.5 text-[10px] tracking-[0.16em] uppercase font-mono transition-all hover:opacity-80"
                    style={{ color: sort.key === key ? `rgb(${accentRGB})` : 'rgba(var(--fg),0.45)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                    {t(label)}
                    <CaretDown size={10} weight="bold"
                      style={{ opacity: sort.key === key ? 1 : 0.25, transform: sort.key === key && sort.dir === -1 ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.id} onClick={() => onSelect?.(r)}
                className="cursor-pointer transition-colors"
                style={{ borderBottom: '1px solid rgba(var(--fg),0.05)' }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(var(--fg),0.04)'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                <td className="pl-3 py-1.5">
                  <div className="w-7 h-7 rounded-md overflow-hidden" style={{ border: '1px solid rgba(var(--fg),0.07)', background: 'rgba(var(--fg),0.04)' }}>
                    {r.coverUrl && <img src={r.coverUrl} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />}
                  </div>
                </td>
                <td className="px-3 py-1.5 text-[13px] font-mono" style={{ color: 'rgba(var(--fg),0.8)', maxWidth: 200 }}>
                  <span className="block truncate">{r.artist || '-'}</span>
                </td>
                <td className="px-3 py-1.5 text-[13px]" style={{ color: 'rgba(var(--fg),0.65)', maxWidth: 240 }}>
                  <span className="block truncate">{r.title || '-'}</span>
                </td>
                <td className="px-3 py-1.5 text-[12px] font-mono whitespace-nowrap" style={{ color: 'rgba(var(--fg),0.5)' }}>{r.catalogNumber || '-'}</td>
                <td className="px-3 py-1.5 text-[12px] font-mono whitespace-nowrap" style={{ color: 'rgba(var(--fg),0.5)' }}>{r.country || '-'}</td>
                <td className="px-3 py-1.5 text-[12px] font-mono whitespace-nowrap" style={{ color: 'rgba(var(--fg),0.5)' }}>{r.year || '-'}</td>
                <td className="px-3 py-1.5 text-[12px] font-mono" style={{ color: 'rgba(var(--fg),0.5)', maxWidth: 180 }}>
                  <span className="block truncate">{r.label || '-'}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ----- VinylCarousel ---------------------------------------------------------

// Which carousel the screen gets. A phone on its side is a full-screen cover
// flow: in landscape the header and toolbars leave the stack about 140px, so
// the carousel takes the whole screen instead. A desktop-width window gets
// the cover flow in the page. Everything else (a phone held upright) keeps
// the angled stack.
const IMMERSIVE_Q = '(orientation: landscape) and (max-height: 540px) and (pointer: coarse)';
const FLOW_Q = '(min-width: 1024px)';
function useMediaQuery(q) {
  const get = () => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches;
  const [on, setOn] = useState(get);
  useEffect(() => {
    const m = window.matchMedia?.(q);
    if (!m) return;
    const f = () => setOn(m.matches);
    f(); m.addEventListener?.('change', f);
    return () => m.removeEventListener?.('change', f);
  }, [q]);
  return on;
}
function useCarouselMode() {
  const immersive = useMediaQuery(IMMERSIVE_Q);
  const wide = useMediaQuery(FLOW_Q);
  return immersive ? 'immersive' : wide ? 'flow' : 'stack';
}

// The full-screen cover flow for a phone on its side. It sits over the app
// (portalled to body, so no transformed ancestor can turn "fixed" into
// "relative") and under the record detail, which opens above it; turning the
// phone upright again is the way out, so it carries no chrome but a caption.
function ImmersiveFlow({ records, index, onIndexChange, onSelect }) {
  const current = records[index];
  useEffect(() => {
    const el = document.documentElement, prev = el.style.overflow;
    el.style.overflow = 'hidden';
    return () => { el.style.overflow = prev; };
  }, []);
  return createPortal(
    <div data-immersive-flow="" className="fixed inset-0 z-40 flex flex-col select-none" style={{ background: 'rgb(var(--bg))' }}>
      <div className="flex-1 min-h-0">
        <div className="h-full">
          <CrateDig variant="flow" live fill records={records} index={index} onIndexChange={onIndexChange} onSelect={onSelect} />
        </div>
      </div>
      {current && (
        <div className="shrink-0 text-center pb-3 pt-1 px-6" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
          <div className="text-[15px] leading-tight truncate"><span className="italic font-display">{current.artist}</span><span className="text-white/45"> · {current.title}</span></div>
          <div className="text-[10px] tracking-[0.22em] uppercase text-white/30 font-mono mt-1">{t('carousel.nOf', { n: index + 1, total: records.length })}</div>
        </div>
      )}
    </div>,
    document.body,
  );
}

// The records themselves are the angled stack (CrateDig, carousel C) on an
// upright phone and the cover flow on its side or on desktop, in the user's
// own sort and filter; everything under it (the record's details, its
// crates, batch select, the arrows and dots) is this component's, as before.
// The index lives here so the arrows, dots and keys drive the stack. Opening a
// record flies its cover into the detail (src/lib/coverFlight.js).
function VinylCarousel({ records, index, onIndexChange, onPrev, onNext, onSelect, onRemove, accentRGB, crateColors = {}, selectMode = false, selectedIds = new Set(), onToggleSelect, onUpdate, allCrates = [], smartCrateNames = [], crateCounts = {} }) {
  const [showCratePicker, setShowCratePicker] = useState(false);
  const [cratePickerInput, setCratePickerInput] = useState('');

  // Close picker when navigating to a different record (must be before early return)
  useEffect(() => { setShowCratePicker(false); }, [index]);

  const mode = useCarouselMode();
  const select = (r, origin) => { onSelect(r); if (origin) flyCover(origin); };
  const current = records[index];
  if (!current) return null;

  return (
    <div className="select-none">
      {mode === 'immersive' && <ImmersiveFlow records={records} index={index} onIndexChange={onIndexChange} onSelect={select} />}
      {mode !== 'immersive' && <div className="mx-auto" style={{ maxWidth: mode === 'flow' ? 'none' : 480 }}>
        <CrateDig key={mode} variant={mode === 'stack' ? 'iso' : 'flow'} live records={records} index={index} onIndexChange={onIndexChange} onSelect={select} />
      </div>}

      {/* Info */}
      <div className="mt-3 text-center">
        <div key={current.id} style={{ animation: "fadeOnly 0.12s ease-out" }}>
        <div className="text-[13px] tracking-[0.25em] uppercase text-white/30 mb-1.5 font-mono flex items-center justify-center gap-2">
          <span>{[current.year, current.format, current.country].filter(Boolean).join(" · ")}</span>
          {current.vinylColor && current.vinylColor !== 'black' && <VinylColorDot colorId={current.vinylColor} size={12} />}
        </div>
        <div className="text-xl md:text-2xl leading-tight font-display"><span className="italic">{current.artist}</span></div>
        <div className="text-base md:text-lg text-white/50 font-display mb-3">{current.title}</div>

        {/* Crate badges + edit toggle */}
        <div className="flex flex-wrap justify-center gap-1.5 mb-2">
          {(current.crates || []).map((c) => {
            const col = crateColors[c] || null;
            return (
              <span key={c} className="inline-flex items-center text-[10px] tracking-[0.12em] uppercase px-2.5 py-1 rounded-full font-mono"
                style={col ? pillGlassStyle(col) : {
                  background: `rgba(${accentRGB},0.10)`,
                  border: `1px solid rgba(${accentRGB},0.22)`,
                  color: 'rgba(var(--fg),0.65)',
                }}>
                {c}
                {(crateCounts[c] || 0) > 0 && (
                  <span style={{ marginLeft: 4, minWidth: 14, height: 14, borderRadius: '50%', background: 'rgba(var(--fg),0.18)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, fontFamily: 'monospace', lineHeight: 1 }}>
                    {crateCounts[c]}
                  </span>
                )}
              </span>
            );
          })}
          {!selectMode && onUpdate && (
            <button onClick={() => { setShowCratePicker(p => !p); setCratePickerInput(''); }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[13px] font-mono transition-all"
              style={{ border: `1px solid ${showCratePicker ? 'rgba(var(--fg),0.22)' : 'rgba(var(--fg),0.1)'}`, color: showCratePicker ? 'rgba(var(--fg),0.65)' : 'rgba(var(--fg),0.3)', background: showCratePicker ? 'rgba(var(--fg),0.07)' : 'transparent' }}>
              {showCratePicker ? <X size={9} /> : <Plus size={9} />}
              {showCratePicker ? t('common.done') : t('coll.crates')}
            </button>
          )}
        </div>

        {/* Inline crate picker */}
        {showCratePicker && onUpdate && (() => {
          const recordCrates = current.crates || [];
          const customOther = allCrates.filter(c => !recordCrates.includes(c) && !GENRE_CRATES.includes(c));
          const toggleCrate = (name) => {
            const next = recordCrates.includes(name) ? recordCrates.filter(c => c !== name) : [...recordCrates, name];
            onUpdate(current.id, { crates: next });
          };
          const addCustom = () => {
            const name = cratePickerInput.trim();
            if (!name || recordCrates.includes(name)) { setCratePickerInput(''); return; }
            onUpdate(current.id, { crates: [...recordCrates, name] });
            setCratePickerInput('');
          };
          return (
            <div className="mx-auto max-w-sm mt-1 mb-2 px-4 py-3 rounded-2xl space-y-2.5" style={{ background: 'rgba(var(--fg),0.04)', border: '1px solid rgba(var(--fg),0.08)' }}>
              {/* Selected */}
              {recordCrates.length > 0 && (
                <div className="flex flex-wrap justify-center gap-1.5">
                  {recordCrates.map(c => (
                    <button key={c} onClick={() => toggleCrate(c)} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[13px] font-mono transition-all" style={{ background: 'rgba(var(--fg),0.09)', border: '1px solid rgba(var(--fg),0.22)', color: 'rgba(var(--fg),0.85)' }}>
                      <Check size={9} weight="bold" />{c}<X size={8} className="opacity-50 ml-0.5" />
                    </button>
                  ))}
                </div>
              )}
              {/* Crate suggestions */}
              {smartCrateNames.length > 0 ? (
                (() => {
                  const smart = [...smartCrateNames].filter(c => !recordCrates.includes(c)).sort();
                  return smart.length > 0 ? (
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {smart.map(c => (
                        <button key={c} onClick={() => toggleCrate(c)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[13px] font-mono transition-all hover:border-white/20 hover:text-white/55" style={{ background: 'transparent', border: '1px solid rgba(var(--fg),0.08)', color: 'rgba(var(--fg),0.32)' }}>
                          <Plus size={9} />{c}
                        </button>
                      ))}
                    </div>
                  ) : null;
                })()
              ) : (
                <>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {GENRE_CRATES.filter(g => !recordCrates.includes(g)).map(g => (
                      <button key={g} onClick={() => toggleCrate(g)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[13px] font-mono transition-all hover:border-white/20 hover:text-white/55" style={{ background: 'transparent', border: '1px solid rgba(var(--fg),0.08)', color: 'rgba(var(--fg),0.32)' }}>
                        <Plus size={9} />{g}
                      </button>
                    ))}
                  </div>
                  {customOther.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {customOther.map(c => (
                        <button key={c} onClick={() => toggleCrate(c)} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[13px] font-mono transition-all hover:border-white/20 hover:text-white/55" style={{ background: 'transparent', border: '1px solid rgba(var(--fg),0.08)', color: 'rgba(var(--fg),0.32)' }}>
                          <Plus size={9} />{c}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
              {/* Custom input */}
              <div className="flex gap-2">
                <input value={cratePickerInput} onChange={e => setCratePickerInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && addCustom()} placeholder={t('result.customCrate')} className="flex-1 rounded-full px-3 py-1.5 text-[14px] font-mono text-white/60 placeholder-white/20 outline-none" style={{ background: 'rgba(var(--fg),0.04)', border: '1px solid rgba(var(--fg),0.09)' }} />
                <button onClick={addCustom} className="px-3 py-1.5 rounded-full text-[13px] font-mono transition-all hover:text-white/70" style={{ border: '1px solid rgba(var(--fg),0.10)', color: 'rgba(var(--fg),0.40)', background: 'transparent' }}>{t('common.add')}</button>
              </div>
            </div>
          );
        })()}

        <div className="text-[13px] tracking-[0.18em] uppercase text-white/20 font-mono">{t('carousel.nOf', { n: index + 1, total: records.length })}</div>
        </div>
      </div>

      {selectMode && current && (
        <div className="mt-4 flex justify-center">
          <button
            onClick={() => onToggleSelect(current.id)}
            className="flex items-center gap-2 px-5 py-2 rounded-full text-[14px] font-mono transition-all"
            style={{
              background: selectedIds.has(current.id) ? `rgba(${accentRGB},0.18)` : 'rgba(var(--fg),0.05)',
              border: `1px solid ${selectedIds.has(current.id) ? `rgba(${accentRGB},0.45)` : 'rgba(var(--fg),0.12)'}`,
              color: selectedIds.has(current.id) ? `rgb(${accentRGB})` : 'rgba(var(--fg),0.45)',
            }}>
            <Check size={11} weight="bold" />
            {selectedIds.has(current.id) ? t('carousel.selected') : t('carousel.addBatch')}
          </button>
        </div>
      )}

      {/* Controls */}
      <div className="flex items-center justify-center gap-4 mt-5">
        <button onClick={onPrev} disabled={index === 0} aria-label={t('carousel.prev')} className="w-9 h-9 rounded-full flex items-center justify-center transition-all disabled:opacity-15" style={{ border: "1px solid rgba(var(--fg),0.10)", background: "rgba(var(--fg),0.03)" }}>
          <CaretLeft size={14} />
        </button>
        {/* Progress dots — click to seek. Capped so the track never overruns the arrows. */}
        {(() => {
          const MAX_DOTS = 30;
          const dotCount = Math.min(records.length, MAX_DOTS);
          // Map the real index onto the (possibly condensed) dot array.
          const activeDot = records.length <= 1 ? 0 : Math.round((index / (records.length - 1)) * (dotCount - 1));
          return (
            <div className="relative flex-1 max-w-[180px] flex items-center justify-between cursor-pointer"
              style={{ height: 16 }}
              onClick={e => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                onIndexChange(Math.round(ratio * (records.length - 1)));
              }}>
              {Array.from({ length: dotCount }, (_, i) => (
                <div key={i} style={{
                  width: i === activeDot ? 4 : 2,
                  height: i === activeDot ? 4 : 2,
                  borderRadius: '50%',
                  flexShrink: 0,
                  transition: 'all 0.2s',
                  background: i === activeDot
                    ? `rgb(${accentRGB})`
                    : i < activeDot
                      ? 'rgba(var(--fg),0.32)'
                      : 'rgba(var(--fg),0.12)',
                  boxShadow: i === activeDot ? `0 0 0 2px rgba(${accentRGB},0.22)` : 'none',
                }} />
              ))}
            </div>
          );
        })()}
        <button onClick={onNext} disabled={index === records.length - 1} aria-label={t('carousel.next')} className="w-9 h-9 rounded-full flex items-center justify-center transition-all disabled:opacity-15" style={{ border: "1px solid rgba(var(--fg),0.10)", background: "rgba(var(--fg),0.03)" }}>
          <CaretRight size={14} />
        </button>
      </div>
    </div>
  );
}

// ----- RecordCard (grid) -----------------------------------------------------

const GRID_PAGE = 60;

function RecordCard({ record, onSelect, onRemove, accentRGB, selectMode = false, selected = false, onToggleSelect, localOnly = false }) {
  return (
    <div className="relative group cursor-pointer" onClick={selectMode ? onToggleSelect : onSelect} style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 240px' }}>
      {/* Selection ring is an outline, not another shadow layer: outline follows
          the border radius and leaves .vv-art-shadow to own the drop shadow. */}
      <div className="aspect-square rounded-xl overflow-hidden mb-2 vv-art-shadow"
        style={selected ? { outline: `2px solid rgb(${accentRGB})`, outlineOffset: 0 } : undefined}>
        {record.coverUrl ? (
          <img src={record.coverUrl} alt={record.title} loading="lazy" decoding="async" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-400" />
        ) : (
          <div className="w-full h-full flex items-center justify-center" style={{ background: `linear-gradient(135deg, rgba(${accentRGB},0.1), rgba(${accentRGB},0.02))` }}>
            <VinylRecord size={28} weight="thin" className="opacity-20" />
          </div>
        )}
        {!selectMode && (
          <div className="absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity" style={{ background: "rgba(0,0,0,0.35)" }}>
            <button onClick={(e) => { e.stopPropagation(); if (window.confirm(t('rec.removeConfirm'))) onRemove(); }} className="absolute top-2 right-2 w-6 h-6 rounded-full bg-red-500/75 flex items-center justify-center">
              <X size={10} weight="bold" className="text-white" />
            </button>
          </div>
        )}
        {selectMode && (
          <div className="absolute top-2 left-2 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all"
            style={{ background: selected ? `rgb(${accentRGB})` : 'rgba(0,0,0,0.5)', borderColor: selected ? `rgb(${accentRGB})` : 'rgba(var(--fg),0.4)' }}>
            {selected && <Check size={9} weight="bold" style={{ color: '#000' }} />}
          </div>
        )}
        {localOnly && !selectMode && (
          <div title={t('rec.localOnly')}
            className="absolute top-2 right-2 w-4 h-4 rounded-full flex items-center justify-center group-hover:opacity-0 transition-opacity"
            style={{ background: 'rgba(251,146,60,0.92)', fontSize: 14, fontWeight: 800, color: '#fff', fontFamily: 'monospace', lineHeight: 1 }}>
            !
          </div>
        )}
      </div>
      <div className="text-[14px] leading-snug font-display truncate text-white/85">{record.artist}</div>
      <div className="text-[13px] text-white/50 truncate font-mono">{record.title}</div>
    </div>
  );
}

// ----- RecordDetailModal -----------------------------------------------------

function RecordDetailModal({ record, collection = [], onClose, onRemove, onUpdate, accentRGB, accessToken, userId, crateColors = {}, allCrates = [], smartCrateNames = [], crateCounts = {} }) {
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  const audioRef = useRef(null);
  const [playingPreview, setPlayingPreview] = useState(null);
  const [imgIdx, setImgIdx] = useState(0);
  // null=not loaded, false=no data, object=loaded. Seeded from the persisted
  // result so a previously checked record shows its graph immediately.
  const [price, setPrice] = useState(record.priceData || null);
  const [priceLoading, setPriceLoading] = useState(false);
  useEffect(() => { setPrice(record.priceData || null); }, [record.id]);
  const [bpmDetecting, setBpmDetecting] = useState(new Set());
  const [localBpms, setLocalBpms] = useState({});
  const [localHots, setLocalHots] = useState(() =>
    Object.fromEntries((record.tracklist || []).map((tk, i) => [i, tk.hot || false]))
  );
  const [localAccent, setLocalAccent] = useState(accentRGB);
  const [crateInput, setCrateInput] = useState('');
  const [showCrateEditor, setShowCrateEditor] = useState(false);
  const [reidentifying, setReidentifying] = useState(false);
  const [searchArtist, setSearchArtist] = useState(record.artist || '');
  const [searchTitle, setSearchTitle] = useState(record.title || '');
  const [searchCatno, setSearchCatno] = useState(record.catalogNumber || '');
  const [reidentifyLoading, setReidentifyLoading] = useState(false);
  const [reidentifyResults, setReidentifyResults] = useState(null);
  // Holds the id of the candidate being applied (truthy = replacement in
  // flight); drives the per-card "Replacing..." overlay.
  const [reidentifyPicking, setReidentifyPicking] = useState(null);
  // Success feedback for a completed replacement: { prev, name }. `prev` is a
  // full snapshot of the overwritten fields so Undo restores them exactly.
  const [replaced, setReplaced] = useState(null);
  const replacedTimer = useRef(null);
  // Which candidate the record is currently filed as, so reopening the list
  // reads as "here is what you chose, here is what else there was".
  const [pickedCandidateId, setPickedCandidateId] = useState(null);
  const reidResultsRef = useRef(null);

  // Reopen the panel on the results rather than on the search form: the list
  // sits below three input rows, which on a phone is entirely off screen.
  const showPreviousResults = () => {
    setReidentifying(true);
    setTimeout(() => reidResultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
  };
  useEffect(() => { setReplaced(null); setPickedCandidateId(null); clearTimeout(replacedTimer.current); }, [record.id]);
  useEffect(() => () => clearTimeout(replacedTimer.current), []);
  const [reidentifyError, setReidentifyError] = useState(null);
  const [enriching, setEnriching] = useState(false);
  const recordCrates = record.crates || [];
  const genreChips = GENRE_CRATES.filter(g => !recordCrates.includes(g));
  const otherCrates = allCrates.filter(c => !recordCrates.includes(c) && !GENRE_CRATES.includes(c));

  const toggleRecordCrate = (name) => {
    const next = recordCrates.includes(name)
      ? recordCrates.filter(c => c !== name)
      : [...recordCrates, name];
    onUpdate?.(record.id, { crates: next });
  };
  const addNewCrate = () => {
    const name = crateInput.trim();
    if (!name || recordCrates.includes(name)) { setCrateInput(''); return; }
    onUpdate?.(record.id, { crates: [...recordCrates, name] });
    setCrateInput('');
  };

  const bpmTriedRef = useRef(new Set());
  const images = record.images?.length ? record.images : (record.coverUrl ? [record.coverUrl] : []);

  // Start with the saved hero image selected, not always index 0
  useEffect(() => {
    const idx = images.findIndex(s => s === record.coverUrl);
    if (idx > 0) setImgIdx(idx);
  }, [record.id]);

  useEffect(() => {
    const src = images[0] || record.coverUrl;
    if (!src) return;
    extractDominantColor(src).then(({ r, g, b }) => setLocalAccent(`${r},${g},${b}`)).catch(() => {});
  }, [record.coverUrl]);

  useEffect(() => {
    if (record.source !== 'discogs_import' || !record.discogsId || (record.tracklist || []).length > 0) return;
    setEnriching(true);
    fetch(`/api/discogs-release?id=${record.discogsId}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (!data) return;
        onUpdate?.(record.id, {
          tracklist: data.tracklist || [],
          country: data.country || record.country || null,
          source: 'discogs',
        });
      })
      .catch(console.error)
      .finally(() => setEnriching(false));
  }, [record.id]);

  useEffect(() => {
    if (!record?.tracklist?.length) return;
    const pending = {};
    let total = 0;

    record.tracklist.forEach((track, i) => {
      if (!track.previewUrl || track.bpm != null || bpmTriedRef.current.has(track.previewUrl)) return;
      bpmTriedRef.current.add(track.previewUrl);
      total++;
      setBpmDetecting(prev => new Set([...prev, i]));

      detectBPM(track.previewUrl, record.genres).then(res => {
        // Only unambiguous readings persist; the Tracks view arbitrates the rest.
        const bpm = (res?.bpm != null && res.alt == null) ? res.bpm : null;
        if (bpm != null) {
          pending[i] = bpm;
          setLocalBpms(prev => ({ ...prev, [i]: bpm }));
        }
        setBpmDetecting(prev => { const s = new Set(prev); s.delete(i); return s; });
        total--;
        if (total === 0 && Object.keys(pending).length > 0 && onUpdate) {
          onUpdate(record.id, {
            tracklist: record.tracklist.map((tk, j) => pending[j] != null ? { ...tk, bpm: pending[j] } : tk),
          });
        }
      });
    });
  }, [record.id]);

  const playPreview = (url) => {
    if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
    if (playingPreview === url) { setPlayingPreview(null); return; }
    const audio = new Audio(url);
    audio.preload = 'auto';
    audioRef.current = audio;
    audio.oncanplay = () => { if (audioRef.current === audio) audio.play().catch(() => {}); };
    setPlayingPreview(url);
    audio.onended = () => { setPlayingPreview(null); audioRef.current = null; };
  };
  useEffect(() => () => audioRef.current?.pause(), []);

  const checkPrice = async () => {
    const discogsId = record.discogsId;
    if (!discogsId) return;
    setPriceLoading(true);
    try {
      const res = await fetch(`/api/price?id=${encodeURIComponent(discogsId)}`, {
        headers: { 'Authorization': `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(20000),
      });
      const data = await res.json();
      const usable = res.ok && (data.conditions?.length || data.floor || data.totalListings) ? data : false;
      setPrice(usable);
      // Persist so the graph shows instantly next time the record is opened.
      if (usable) onUpdate?.(record.id, { priceData: usable, priceCheckedAt: usable.checkedAt || Date.now() });
    } catch {
      setPrice(false);
    }
    setPriceLoading(false);
  };

  const toggleHot = (trackIdx) => {
    const newHot = !localHots[trackIdx];
    setLocalHots(prev => ({ ...prev, [trackIdx]: newHot }));
    if (onUpdate) {
      onUpdate(record.id, {
        tracklist: (record.tracklist || []).map((tk, i) => i === trackIdx ? { ...tk, hot: newHot } : tk),
      });
    }
  };

  const doReidentifySearch = async () => {
    setReidentifyLoading(true);
    setReidentifyResults(null);
    setPickedCandidateId(null);
    setReidentifyError(null);
    try {
      const res = await fetch('/api/discogs-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ artist: searchArtist, title: searchTitle, catalogNumber: searchCatno }),
      });
      const data = await res.json();
      // Never show a failed search as "no results" (rate limits, hiccups).
      if (!res.ok) throw new Error(data.error || `Search failed (${res.status})`);
      setReidentifyResults(data.matches || []);
    } catch (err) {
      setReidentifyError(`Search failed: ${err.message || 'connection error'}. Try again in a moment.`);
    }
    setReidentifyLoading(false);
  };

  const pickReidentifyCandidate = async (candidate) => {
    setReidentifyPicking(candidate.id);
    setReidentifyError(null);
    try {
      // freshAccessToken refreshes an expired token (timeout-guarded so it can
      // never hang the picker); a 401 then forces one refresh + retry so an
      // idle-expired token doesn't fail the re-identify.
      const sendReident = (tok) => fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${tok}` },
        body: JSON.stringify({ discogsId: candidate.id }),
        signal: AbortSignal.timeout(50000),
      });
      const reidentToken = await freshAccessToken(accessToken);
      let res = await sendReident(reidentToken);
      if (res.status === 401) {
        const { data } = await Promise.race([
          supabase.auth.refreshSession(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('refresh timeout')), 8000)),
        ]).catch(() => ({ data: null }));
        const refreshed = data?.session?.access_token;
        if (refreshed && refreshed !== reidentToken) res = await sendReident(refreshed);
      }
      if (!res.ok) throw new Error(`API ${res.status}`);
      const data = await res.json();
      if (!data.release) throw new Error(data.error || t('err.noRelease'));
      if (onUpdate) {
        const r = data.release;
        // Snapshot every field the replacement overwrites, so the success
        // banner's Undo can restore the previous release exactly (including
        // the old tracklist with its BPM/key data).
        const prev = {
          discogsId: record.discogsId ?? null,
          artist: record.artist, title: record.title,
          label: record.label ?? null, catalogNumber: record.catalogNumber ?? null,
          year: record.year ?? null, country: record.country ?? null,
          format: record.format ?? null,
          genres: record.genres || [], tracklist: record.tracklist || [],
          coverUrl: record.coverUrl || null, images: record.images || [],
          identified: record.identified ?? true,
          confidence: record.confidence || 'high',
          source: record.source || 'discogs',
          notes: record.notes || '',
        };
        onUpdate(record.id, {
          discogsId: r.id || candidate.id,
          artist: r.artist || record.artist,
          title: r.title || record.title,
          label: r.label ?? record.label,
          catalogNumber: r.catalogNumber ?? record.catalogNumber,
          year: r.year ?? record.year,
          country: r.country ?? record.country,
          format: r.format ?? record.format,
          genres: r.genres?.length ? r.genres : record.genres,
          tracklist: r.tracklist?.length ? r.tracklist : record.tracklist,
          coverUrl: r.coverUrl || record.coverUrl,
          images: r.images?.length ? r.images : record.images,
          identified: true,
          confidence: 'high',
          source: r.source || 'discogs',
          notes: r.notes || '',
        });
        if (r.coverUrl) extractDominantColor(r.coverUrl).then(setLocalAccent).catch(() => {});
        // Year and country together, because the country is usually what
        // separates two pressings of the same release, which is exactly the
        // choice being confirmed here. Resolved the same way the update above
        // resolves them, so the message names what was actually filed.
        const filedYear = r.year ?? record.year;
        const filedCountry = r.country ?? record.country;
        const filedMeta = [filedYear, filedCountry].filter(Boolean).join(', ');
        const newId = String(r.id || candidate.id);
        const otherCopies = collection.filter(x => x.id !== record.id && x.discogsId && String(x.discogsId) === newId).length;
        setReplaced({
          prev,
          copies: otherCopies + 1,
          name: [r.artist || record.artist, r.title || record.title].filter(Boolean).join(' - ')
            + (filedMeta ? ` (${filedMeta})` : ''),
        });
        clearTimeout(replacedTimer.current);
        replacedTimer.current = setTimeout(() => setReplaced(null), 10000);
      }
      // The results are deliberately NOT cleared. A pick that turns out wrong
      // used to cost a second Discogs search for a list that was on screen
      // moments earlier; keeping it means "Pick another" is instant and free.
      setReidentifying(false);
      setPickedCandidateId(candidate.id);
    } catch (err) {
      // Keep the panel and results open so the user can retry.
      console.error('[reidentify]', err);
      setReidentifyError(err.name === 'TimeoutError'
        ? t('err.releaseTimeout')
        : t('err.releaseDetails'));
    }
    setReidentifyPicking(null);
  };

  // Restore the release exactly as it was before the last re-identify pick.
  const undoReplace = () => {
    if (!replaced) return;
    setPickedCandidateId(null);
    onUpdate?.(record.id, replaced.prev);
    if (replaced.prev.coverUrl) extractDominantColor(replaced.prev.coverUrl).then(setLocalAccent).catch(() => {});
    clearTimeout(replacedTimer.current);
    setReplaced(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.80)", backdropFilter: "blur(10px)" }} onClick={onClose}>
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl" style={{ background: "rgba(var(--bg),0.99)", border: "1px solid rgba(var(--fg),0.08)", boxShadow: "0 40px 100px -20px rgba(0,0,0,0.95)" }} onClick={(e) => e.stopPropagation()}>

        {/* Close bar: a circled X above its label. The whole bar stays the tap
            target, which is what makes it easy to hit on mobile; the circle is
            the affordance, not the hit area. Acid on dark, ink on light, both
            hard-coded rather than themed so the control keeps one identity. */}
        <button onClick={onClose} className="w-full flex flex-col items-center gap-1.5 pt-3 pb-3 transition-opacity hover:opacity-70 active:opacity-50" aria-label={t('common.close')}>
          <span className="flex items-center justify-center rounded-full"
            style={{
              width: 28, height: 28,
              border: `1.5px solid ${isLight ? '#08080c' : '#cafe04'}`,
              color: isLight ? '#08080c' : '#cafe04',
            }}>
            <X size={14} weight="bold" />
          </span>
          <span className="text-[13px] tracking-[0.22em] uppercase font-mono" style={{ color: isLight ? '#08080c' : '#cafe04' }}>{t('common.close')}</span>
        </button>

        <div className="px-6 md:px-8 pb-8">

        {/* grid-cols-1 (minmax(0,1fr)) is load-bearing on mobile: without an
            explicit template the single auto track sizes to its items'
            max-content, and the thumbnail strip contributes its FULL content
            width even though it is overflow-x-auto (8 thumbs = 362px). Fresh
            scans carry big Discogs image galleries, so the track -- and the
            cover above it -- blew out past the viewport; older records with
            fewer images happened to fit. minmax(0,1fr) ignores content size
            entirely; min-w-0 keeps long meta text in check too. */}
        <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-5 mb-6">
          <div className="min-w-0">
            {/* Small spread so the shadow keeps the 12px radius (see .vv-art-shadow). */}
            <div data-detail-cover="" className="aspect-square rounded-xl overflow-hidden mb-2" style={{ boxShadow: `0 2px 5px rgba(0,0,0,0.20), 0 10px 24px -4px rgba(${localAccent},0.35)` }}>
              {images[imgIdx] ? (
                <img src={images[imgIdx]} alt={record.title} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center" style={{ background: `rgba(${localAccent},0.07)` }}>
                  <VinylRecord size={28} weight="thin" className="opacity-20" />
                </div>
              )}
            </div>
            {/* Always rendered: the add-your-own tile lives at the end of it,
                and a record with no artwork is exactly where it is wanted. */}
            <div className="flex gap-1.5 overflow-x-auto">
              {images.map((src, i) => (
                  <button key={i} onClick={() => {
                    setImgIdx(i);
                    if (src !== record.coverUrl && onUpdate) onUpdate(record.id, { coverUrl: src });
                  }} className="relative shrink-0 w-10 h-10 rounded-md overflow-hidden transition-all" style={{ opacity: imgIdx === i ? 1 : 0.45, border: imgIdx === i ? "1px solid rgba(120,220,140,0.70)" : "1px solid rgba(var(--fg),0.08)", boxShadow: imgIdx === i ? "0 0 10px -2px rgba(120,220,140,0.45)" : "none" }}>
                    <img src={src} alt="" className="w-full h-full object-cover" />
                    {imgIdx === i && (
                      <div className="absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full flex items-center justify-center" style={{ background: "rgba(60,190,90,0.95)", border: "1px solid rgba(var(--fg),0.30)" }}>
                        <Check size={7} weight="bold" style={{ color: "#fff" }} />
                      </div>
                    )}
                </button>
              ))}
              <AddCoverTile px={40} userId={userId} onAdd={(url) => {
                onUpdate?.(record.id, { images: [...images, url], coverUrl: url });
                setImgIdx(images.length);
              }} />
            </div>
          </div>
          <div className="flex flex-col justify-center min-w-0">
            <div className="text-[13px] tracking-[0.2em] uppercase text-white/45 mb-2 font-mono">{[record.year, record.format, record.country].filter(Boolean).join(" · ")}</div>
            <div className="text-xl leading-tight mb-0.5 font-display"><span className="italic">{record.artist}</span></div>
            <div className="text-base text-white/65 font-display mb-3">{record.title}</div>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {record.label && <Pill label={t('rec.label')} value={record.label} />}
              {record.catalogNumber && <Pill label={t('rec.cat')} value={record.catalogNumber} mono />}
            </div>
            <div className="flex items-center gap-4 mb-3">
              <ConditionSelect icon={<Mountains size={16} />} value={record.mediaCondition || ''} onChange={v => onUpdate?.(record.id, { mediaCondition: v })} />
              <ConditionSelect icon={<ImageSquare size={16} />} value={record.sleeveCondition || ''} onChange={v => onUpdate?.(record.id, { sleeveCondition: v })} />
              <VinylColorSelect value={record.vinylColor || 'black'} onChange={v => onUpdate?.(record.id, { vinylColor: v })} />
            </div>
            <div>
              <div className="text-[11px] tracking-[0.2em] uppercase text-white/40 font-mono mb-1.5">{t('coll.crates')}</div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {recordCrates.map((c) => {
                  const col = crateColors[c] || null;
                  return (
                    <button key={c} onClick={() => toggleRecordCrate(c)}
                      className="inline-flex items-center gap-1.5 text-[10px] tracking-[0.12em] uppercase px-2.5 py-1 rounded-full font-mono transition-all hover:opacity-80"
                      style={col ? pillGlassStyle(col) : {
                        background: `rgba(${localAccent},0.10)`,
                        border: `1px solid rgba(${localAccent},0.22)`,
                        color: 'rgba(var(--fg),0.65)',
                      }}>
                      {c}
                      {(crateCounts[c] || 0) > 0 && (
                        <span style={{ minWidth: 14, height: 14, borderRadius: '50%', background: 'rgba(var(--fg),0.18)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, fontFamily: 'monospace', lineHeight: 1 }}>
                          {crateCounts[c]}
                        </span>
                      )}
                      <X size={9} className="opacity-50 ml-0.5" />
                    </button>
                  );
                })}
                {recordCrates.length === 0 && !showCrateEditor && (
                  <span className="text-[13px] font-mono text-white/25">{t('rec.noCrate')}</span>
                )}
                <button onClick={() => { setShowCrateEditor(p => !p); setCrateInput(''); }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[13px] font-mono transition-all"
                  style={{ border: `1px solid ${showCrateEditor ? 'rgba(var(--fg),0.18)' : 'rgba(var(--fg),0.08)'}`, color: showCrateEditor ? 'rgba(var(--fg),0.55)' : 'rgba(var(--fg),0.28)', background: 'transparent' }}>
                  {showCrateEditor ? <X size={9} /> : <Plus size={9} />}
                  {showCrateEditor ? t('common.done') : t('common.edit')}
                </button>
              </div>
              {showCrateEditor && (
                <div className="space-y-2 mt-1">
                  {smartCrateNames.length > 0 ? (
                    (() => {
                      const smart = [...smartCrateNames].filter(c => !recordCrates.includes(c)).sort();
                      return smart.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {smart.map((c) => (
                            <button key={c} onClick={() => toggleRecordCrate(c)}
                              className="inline-flex items-center gap-1 text-[13px] tracking-[0.12em] uppercase px-2.5 py-1 rounded-full font-mono transition-all hover:text-white/60 hover:border-white/20"
                              style={{ background: 'transparent', border: '1px solid rgba(var(--fg),0.08)', color: 'rgba(var(--fg),0.35)' }}>
                              <Plus size={9} />{c}
                            </button>
                          ))}
                        </div>
                      ) : null;
                    })()
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-1.5">
                        {genreChips.map((g) => (
                          <button key={g} onClick={() => toggleRecordCrate(g)}
                            className="inline-flex items-center gap-1 text-[13px] tracking-[0.12em] uppercase px-2.5 py-1 rounded-full font-mono transition-all hover:text-white/55 hover:border-white/20"
                            style={{ background: 'transparent', border: '1px solid rgba(var(--fg),0.08)', color: 'rgba(var(--fg),0.32)' }}>
                            <Plus size={9} />{g}
                          </button>
                        ))}
                      </div>
                      {otherCrates.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {otherCrates.map((c) => (
                            <button key={c} onClick={() => toggleRecordCrate(c)}
                              className="inline-flex items-center gap-1 text-[13px] tracking-[0.12em] uppercase px-2.5 py-1 rounded-full font-mono transition-all hover:text-white/60 hover:border-white/20"
                              style={{ background: 'transparent', border: '1px solid rgba(var(--fg),0.08)', color: 'rgba(var(--fg),0.35)' }}>
                              <Plus size={10} />{c}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                  <div className="flex items-center gap-2">
                    <input value={crateInput} onChange={(e) => setCrateInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && addNewCrate()}
                      placeholder={t('result.customCrate')}
                      className="flex-1 rounded-full px-3 py-1.5 text-[14px] font-mono text-white/65 placeholder-white/20 outline-none"
                      style={{ background: 'rgba(var(--fg),0.04)', border: '1px solid rgba(var(--fg),0.09)' }} />
                    <button onClick={addNewCrate}
                      className="px-3 py-1.5 rounded-full text-[13px] font-mono transition-all hover:text-white/70"
                      style={{ border: '1px solid rgba(var(--fg),0.10)', color: 'rgba(var(--fg),0.40)', background: 'transparent' }}>
                      {t('common.add')}
                    </button>
                  </div>
                </div>
              )}
            </div>
            {record.tags && record.tags.length > 0 && (
              <div className="mt-2">
                <div className="text-[11px] tracking-[0.2em] uppercase text-white/40 font-mono mb-1.5">{t('result.tags')}</div>
                <div className="flex flex-wrap gap-1.5">
                  {record.tags.map((tk) => (
                    <span key={tk} className="inline-flex items-center gap-1 text-[13px] px-2.5 py-1 rounded-full font-mono" style={{ background: `rgba(${localAccent},${isLight ? 0.12 : 0.07})`, border: `1px solid rgba(${localAccent},${isLight ? 0.28 : 0.16})`, color: `rgba(${localAccent},${isLight ? 1 : 0.65})` }}>{tk}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {enriching && (
          <div className="mb-3" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="w-3 h-3 rounded-full border border-t-transparent animate-spin" style={{ borderColor: 'rgba(var(--fg),0.3)', borderTopColor: 'transparent' }} />
            <span style={{ fontSize: 13, fontFamily: 'monospace', color: 'rgba(var(--fg),0.35)', letterSpacing: '0.15em', textTransform: 'uppercase' }}>{t('rec.loadingTracks')}</span>
          </div>
        )}

        {/* Replacement confirmation: names the new release and offers a full
            Undo (restores the pre-replacement snapshot), which is what makes
            an instant, confirmation-free swap safe. Auto-dismisses. */}
        {replaced && (
          // Stacked on a phone, one row from sm up. Two shrink-0 buttons and a
          // flex-1 message do not share 360px: the buttons held their width and
          // squeezed the release name down to a word per line, running under
          // them. The message gets the full width on mobile and the actions sit
          // beneath it.
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3 rounded-2xl" style={{ background: '#cafe04', color: '#08080c', animation: 'fadeUp 0.3s ease-out' }}>
            <div className="flex items-start gap-2.5 min-w-0 sm:flex-1">
              <Check size={16} weight="bold" className="shrink-0" style={{ marginTop: 1 }} />
              <div className="min-w-0 text-[13px] font-mono leading-snug">
                <span style={{ fontWeight: 700 }}>{t('rec.replaced')}</span> {t('rec.nowFiled', { name: replaced.name })}
                {replaced.copies > 1 && (
                  // Owning two copies is real, so this is said, not refused.
                  // But re-identifying a record onto a release already in the
                  // collection is also how a duplicate gets made by accident.
                  <span data-reid-copies className="block mt-1">{t('rec.copiesOwned', { count: replaced.copies })}</span>
                )}
              </div>
            </div>
            {/* Two different intents: Undo puts back what you had, Pick another
                goes straight back to the alternatives. The list is still in
                state, so this reopens it without touching the network. */}
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
              {reidentifyResults?.length > 0 && (
                <button onClick={showPreviousResults} className="px-3 py-1.5 rounded-full text-[12px] font-mono font-bold uppercase tracking-[0.08em] transition-all active:scale-95 whitespace-nowrap" style={{ background: 'transparent', color: '#08080c', border: '1px solid rgba(8,8,12,0.35)' }}>
                  {t('rec.pickAnother')}
                </button>
              )}
              <button onClick={undoReplace} className="px-3 py-1.5 rounded-full text-[12px] font-mono font-bold uppercase tracking-[0.08em] transition-all active:scale-95 whitespace-nowrap" style={{ background: '#08080c', color: '#cafe04' }}>
                {t('common.undo')}
              </button>
            </div>
          </div>
        )}

        {/* Re-identify -- promoted: correcting a wrong or draft match is the
            primary fix-up action, so it sits above the fold. Theme-aware via
            .vv-reid-btn (index.css): acid in dark mode, ink/white in light. */}
        <div className="mb-5">
          <button onClick={() => { setReidentifying(p => !p); setReidentifyError(null); }}
            data-open={reidentifying ? 'true' : undefined}
            className="vv-reid-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] tracking-[0.12em] uppercase font-mono transition-all active:scale-95">
            <Scan size={11} weight="bold" />
            {reidentifying ? t('common.close') : record.identified === false ? t('rec.identify') : t('rec.reidentify')}
          </button>
          {record.identified === false && !reidentifying && (
            <div className="mt-2 text-[13px] font-mono" style={{ color: 'rgba(var(--fg),0.40)' }}>
              {t('rec.unmatched')}
            </div>
          )}
        </div>

        {/* Re-identify panel */}
        {reidentifying && (
          <div className="mb-5 p-4 rounded-2xl" style={{ background: 'rgba(var(--fg),0.03)', border: '1px solid rgba(var(--fg),0.08)' }}>
            <div className="text-[11px] tracking-[0.22em] uppercase font-mono text-white/25 mb-3">{t('rec.findCorrect')}</div>
            <div className="flex flex-col gap-2 mb-3">
              {[
                { label: t('sort.artist'), val: searchArtist, set: setSearchArtist },
                { label: t('sort.title'), val: searchTitle, set: setSearchTitle },
                { label: t('rec.cat'), val: searchCatno, set: setSearchCatno },
              ].map(({ label, val, set }) => (
                <div key={label} className="flex items-center gap-2">
                  <span style={{ width: 40, fontSize: 14, fontFamily: 'monospace', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'rgba(var(--fg),0.28)', flexShrink: 0 }}>{label}</span>
                  <input value={val} onChange={e => set(e.target.value)} onKeyDown={e => e.key === 'Enter' && doReidentifySearch()} className="flex-1 rounded-full px-3 py-1.5 text-[14px] font-mono text-white/70 placeholder-white/20 outline-none" style={{ background: 'rgba(var(--fg),0.05)', border: '1px solid rgba(var(--fg),0.10)' }} />
                </div>
              ))}
            </div>
            <button onClick={doReidentifySearch} disabled={reidentifyLoading} className="vv-search-btn flex items-center gap-2 px-4 py-2 rounded-full text-[14px] font-mono transition-all disabled:opacity-40">
              {reidentifyLoading ? <><div className="w-3 h-3 rounded-full border border-t-transparent animate-spin" style={{ borderColor: `rgba(${localAccent},0.4)`, borderTopColor: 'transparent' }} />{t('common.searching')}</> : <><MagnifyingGlass size={12} />{t('rec.searchDiscogs')}</>}
            </button>
            {reidentifyError && <div className="mt-2 text-[13px] font-mono text-red-400/70">{reidentifyError}</div>}
            {reidentifyResults !== null && reidentifyResults.length === 0 && !reidentifyLoading && (
              <div className="mt-3 text-[14px] font-mono text-white/30">{t('rec.noResults')}</div>
            )}
            {reidentifyResults && reidentifyResults.length > 0 && (
              <div ref={reidResultsRef} className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
                {reidentifyResults.map(c => (
                  <button key={c.id} onClick={() => pickReidentifyCandidate(c)} disabled={!!reidentifyPicking}
                    className="relative text-left p-2.5 rounded-xl text-[13px] transition-all hover:bg-white/5"
                    style={{
                      border: reidentifyPicking === c.id || pickedCandidateId === c.id
                        ? '1px solid rgba(202,254,4,0.85)'
                        : '1px solid rgba(var(--fg),0.07)',
                      opacity: reidentifyPicking && reidentifyPicking !== c.id ? 0.35 : 1,
                    }}>
                    {pickedCandidateId === c.id && !reidentifyPicking && (
                      <div className="absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded-full flex items-center gap-1" style={{ background: '#cafe04', color: '#08080c' }}>
                        <Check size={8} weight="bold" />
                        <span className="text-[9px] font-mono font-bold uppercase tracking-[0.1em]">{t('rec.current')}</span>
                      </div>
                    )}
                    {reidentifyPicking === c.id && (
                      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-xl" style={{ background: 'rgba(0,0,0,0.55)' }}>
                        <div className="w-5 h-5 rounded-full border-2 animate-spin" style={{ borderColor: 'rgba(202,254,4,0.35)', borderTopColor: '#cafe04' }} />
                        <span className="text-[11px] font-mono uppercase tracking-[0.15em]" style={{ color: '#cafe04' }}>{t('rec.replacing')}</span>
                      </div>
                    )}
                    {c.coverUrl && <img src={c.coverUrl} alt="" loading="lazy" decoding="async" className="w-full aspect-square object-cover rounded-lg mb-1.5 opacity-80" />}
                    <div className="font-mono text-white/60 truncate">{c.artist}</div>
                    <div className="text-white/40 truncate">{c.recordTitle}</div>
                    <div className="text-white/25 font-mono text-[11px] mt-0.5">{[c.catalogNumber, c.year].filter(Boolean).join(' · ')}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {record.tracklist && record.tracklist.length > 0 && (
          <div className="mb-5">
            <div className="text-[13px] tracking-[0.2em] uppercase text-white/40 mb-3 font-mono">{t('rec.tracklist')}</div>
            <div className="space-y-0.5">
              {record.tracklist.map((track, i) => (
                <TrackRow key={i} track={{ ...track, bpm: track.bpm ?? localBpms[i] ?? null, hot: localHots[i] ?? track.hot ?? false }} index={i} accentRGB={accentRGB} playingPreview={playingPreview} onPlay={playPreview} bpmLoading={bpmDetecting.has(i)} onHotToggle={toggleHot} />
              ))}
            </div>
          </div>
        )}

        {/* Price check */}
        {record.discogsId && (
          <div className="mb-5">
            {price === null && (
              <button onClick={checkPrice} disabled={priceLoading} className="flex items-center gap-2 px-4 py-2 rounded-full text-[14px] font-mono transition-all disabled:opacity-50" style={{ border: "1px solid rgba(var(--fg),0.10)", color: "rgba(var(--fg),0.45)", background: "rgba(var(--fg),0.025)" }}>
                {priceLoading
                  ? <><div className="w-3 h-3 rounded-full border border-t-transparent animate-spin" style={{ borderColor: "rgba(var(--fg),0.3)", borderTopColor: "transparent" }} />{t('price.checking')}</>
                  : <><MagnifyingGlass size={12} />{t('price.check')}</>
                }
              </button>
            )}
            {price === false && (
              <div className="text-[14px] font-mono text-white/25">{t('price.none')}</div>
            )}
            {price && typeof price === "object" && (
              <PriceGraph price={price} accentRGB={localAccent} mediaCondition={record.mediaCondition || ''} onRefresh={checkPrice} refreshing={priceLoading} />
            )}
          </div>
        )}

        <div className="flex items-center gap-3 mb-3 flex-wrap">
          <button onClick={() => { if (window.confirm(t('rec.removeConfirm'))) onRemove(); }} className="flex items-center gap-2 px-4 py-2 rounded-full text-[14px] font-mono transition-all" style={{ color: "rgba(220,100,100,0.60)", border: "1px solid rgba(220,100,100,0.15)", background: "transparent" }}>
            <Trash size={12} />{t('rec.remove')}
          </button>
        </div>
        </div>{/* end px-6 content wrapper */}
      </div>
    </div>
  );
}

// ----- PriceGraph ------------------------------------------------------------

const PRICE_GRAPH_GRADES = ['M', 'NM', 'VG+', 'VG', 'G+', 'G'];
const PRICE_GRADE_NAMES = {
  M: 'Mint', NM: 'Near Mint', 'VG+': 'Very Good Plus',
  VG: 'Very Good', 'G+': 'Good Plus', G: 'Good',
};

// Ordinal colour ramp for the condition bars: the record's accent hue with
// monotone lightness steps (best grade brightest). Both endpoints are anchored
// by construction -- the dark end lifted until it clears 2:1 contrast on the
// surface, the light end pushed toward white until the ramp spans enough
// lightness for visible per-step gaps -- so any album-cover accent yields a
// legible ramp on the dark UI.
function conditionRamp(accentStr, steps = 6) {
  const accent = (accentStr || '150,150,150').split(',').map(n => parseInt(n, 10) || 0);
  const SURFACE = [18, 18, 18];
  const WHITE = [255, 255, 255];
  const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const relLum = rgb => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  const contrast = (a, b) => { const [hi, lo] = [relLum(a), relLum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  const okL = rgb => Math.cbrt(relLum(rgb));
  const mix = (a, b, tk) => a.map((c, i) => c + (b[i] - c) * tk);

  const mx = Math.max(...accent, 1);
  const base = accent.map(c => c * (200 / mx));
  let dark = mix(base, SURFACE, 0.5);
  for (let i = 0; i < 30 && contrast(dark, SURFACE) < 2.15; i++) dark = mix(dark, WHITE, 0.05);
  let light = mix(base, WHITE, 0.5);
  for (let i = 0; i < 30 && okL(light) - okL(dark) < 0.36; i++) light = mix(light, WHITE, 0.08);
  return Array.from({ length: steps }, (_, i) =>
    `rgb(${mix(light, dark, i / (steps - 1)).map(Math.round).join(',')})`);
}

function PriceGraph({ price, accentRGB, mediaCondition, onRefresh, refreshing }) {
  const cur = price.currency || '';
  const fmt = v => `${cur} ${v.toFixed(2)}`.trim();

  const conditions = PRICE_GRAPH_GRADES
    .map(grade => ({ grade, value: (price.conditions || []).find(c => c.grade === grade)?.value }))
    .filter(c => c.value != null);
  const maxValue = conditions.length ? Math.max(...conditions.map(c => c.value)) : 0;
  const ramp = conditionRamp(accentRGB, Math.max(conditions.length, 2));

  // The headline number: the suggestion matching the user's own graded copy,
  // falling back to VG+ (the most common trading grade).
  const ownGrade = conditions.some(c => c.grade === mediaCondition) ? mediaCondition : null;
  const headGrade = ownGrade || (conditions.some(c => c.grade === 'VG+') ? 'VG+' : conditions[0]?.grade);
  const headline = conditions.find(c => c.grade === headGrade);

  const checked = price.checkedAt
    ? new Date(price.checkedAt).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' })
    : null;
  const sellerHint = /^http_(401|403|404)$/.test(price.suggestionsStatus || '');

  return (
    <div className="rounded-2xl px-4 py-3" style={{ background: 'rgba(var(--fg),0.02)', border: '1px solid rgba(var(--fg),0.07)' }}>
      <div className="flex items-baseline justify-between flex-wrap gap-x-3 gap-y-0.5 mb-3">
        <span className="text-[11px] tracking-[0.25em] uppercase font-mono" style={{ color: 'rgba(var(--fg),0.25)' }}>{t('price.market')}</span>
        <span className="text-[11px] font-mono flex items-baseline gap-2 text-right" style={{ color: 'rgba(var(--fg),0.22)' }}>
          {price.totalListings > 0 && <span>{price.totalListings} for sale{!conditions.length && price.floor ? ` · from ${fmt(price.floor.value)}` : ''}</span>}
          <button onClick={onRefresh} disabled={refreshing} className="underline-offset-2 hover:underline disabled:opacity-40" style={{ color: 'rgba(var(--fg),0.3)' }}>
            {refreshing ? '...' : (checked ? t('price.checked', { when: checked }) : t('price.refresh'))}
          </button>
        </span>
      </div>

      {conditions.length > 0 ? (
        <>
          {headline && (
            <div className="mb-3">
              <div className="text-[11px] tracking-[0.18em] uppercase font-mono mb-0.5" style={{ color: 'rgba(var(--fg),0.22)' }}>
                {ownGrade ? t('price.yours', { grade: ownGrade }) : t('price.typical', { grade: headGrade })}
              </div>
              <div className="text-[20px] font-mono" style={{ color: `rgba(${accentRGB},0.9)` }}>{fmt(headline.value)}</div>
            </div>
          )}
          <div className="flex flex-col gap-[5px]" role="table" aria-label={t('price.aria')}>
            {conditions.map(({ grade, value }, i) => (
              <div key={grade} role="row" className="grid items-center gap-2" style={{ gridTemplateColumns: '36px 1fr 64px' }}
                title={`${PRICE_GRADE_NAMES[grade]} (${grade}) · ${fmt(value)}`}>
                <span role="rowheader" className="text-[11px] font-mono flex items-center gap-1" style={{ color: grade === ownGrade ? 'rgba(var(--fg),0.8)' : 'rgba(var(--fg),0.35)' }}>
                  {grade === ownGrade && <span className="w-[5px] h-[5px] rounded-full shrink-0" style={{ background: `rgb(${accentRGB})` }} />}
                  {grade}
                </span>
                <div className="h-[13px] rounded-r" style={{ background: 'rgba(var(--fg),0.035)' }}>
                  <div className="h-full" style={{
                    width: `${Math.max((value / maxValue) * 100, 3)}%`,
                    background: ramp[i],
                    borderRadius: '1px 4px 4px 1px',
                  }} />
                </div>
                <span role="cell" className="text-[12px] font-mono text-right" style={{ color: grade === ownGrade ? 'rgba(var(--fg),0.8)' : 'rgba(var(--fg),0.45)', fontVariantNumeric: 'tabular-nums' }}>
                  {value.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-2.5 text-[10px] font-mono" style={{ color: 'rgba(var(--fg),0.18)' }}>
            {t('price.source')}
          </div>
        </>
      ) : (
        <div className="text-[13px] font-mono leading-relaxed" style={{ color: 'rgba(var(--fg),0.3)' }}>
          {price.totalListings === 0 && (price.floor ? <>{t('price.cheapest', { price: fmt(price.floor.value) })} </> : <>{t('price.noActive')} </>)}
          {sellerHint
            ? t('price.sellerHint')
            : t('price.noHistory')}
        </div>
      )}
    </div>
  );
}

// ----- AccountModal -----------------------------------------------------------

// A section the current tier cannot reach. It still opens, and still says what
// it is for: a row that silently does nothing, or one that vanishes, both read
// as a bug rather than as a price.
function SectionLocked({ note, onUnlock }) {
  return (
    <div style={{ padding: '2px 0 4px' }}>
      <p style={{ fontSize: 15, fontFamily: 'monospace', color: 'rgba(var(--fg),0.35)', lineHeight: 1.6, marginBottom: 12 }}>
        {note}
      </p>
      <button onClick={onUnlock}
        style={{ padding: '9px 16px', borderRadius: 999, fontSize: 13, fontFamily: 'monospace', letterSpacing: '0.1em',
                 textTransform: 'uppercase', background: ACID, color: '#08080c',
                 border: 'none', cursor: 'pointer' }}>
        {t('common.seePlans')}
      </button>
    </div>
  );
}

function AccountSection({ label, open, onToggle, locked = false, lockNote, onUnlock, children }) {
  return (
    <div style={{ borderBottom: '1px solid rgba(var(--fg),0.07)' }}>
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between py-3.5 text-left transition-colors"
        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '14px 0' }}>
        {/* Menu rows carry real weight: at 0.4 the labels washed out to near
            invisible against the light theme's warm paper background. */}
        <span style={{ fontSize: 13, fontFamily: 'monospace', color: open ? 'rgba(var(--fg),0.95)' : 'rgba(var(--fg),0.8)', display: 'flex', alignItems: 'center', gap: 7 }}>
          {label}
          {locked && <LockSimple size={10} weight="fill" style={{ color: 'rgba(var(--fg),0.4)' }} />}
        </span>
        <CaretRight size={12} style={{ color: 'rgba(var(--fg),0.45)', transform: open ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s' }} />
      </button>
      {open && <div className="pb-4">{locked ? <SectionLocked note={lockNote} onUnlock={onUnlock} /> : children}</div>}
    </div>
  );
}

// A menu row that navigates to its own panel rather than expanding in place.
// Same shape as AccountSection so the list reads as one thing; the caret does
// not rotate, because nothing opens underneath it.
function AccountLink({ label, onClick }) {
  return (
    <div style={{ borderBottom: '1px solid rgba(var(--fg),0.07)' }}>
      <button
        onClick={onClick}
        className="w-full flex items-center justify-between text-left transition-colors"
        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '14px 0' }}>
        <span style={{ fontSize: 13, fontFamily: 'monospace', color: 'rgba(var(--fg),0.8)' }}>{label}</span>
        <CaretRight size={12} style={{ color: 'rgba(var(--fg),0.45)' }} />
      </button>
    </div>
  );
}

function AccountModal({ user, profile, accentRGB, isDark, onOpenBadges, onToggleTheme, onClose, onSignOut, onUpdateDisplayName, onUpdateProfile, onUpdateAvatar, onViewProfile, onPrintLabels, onDownloadCSV, onAddRecordsBulk, collection, onUpdateRecord, onRemoveRecord, onReload, isAdmin, onOpenAdmin, onUpgrade, tier, isPaid, canImport = true, onManageSubscription }) {
  const currentName = user?.user_metadata?.display_name || profile?.display_name || user?.email?.split('@')[0] || '';
  const [displayName, setDisplayName] = useState(currentName);
  const [resetSent, setResetSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [openSection, setOpenSection] = useState(null);
  const [billingBusy, setBillingBusy] = useState(false);
  const [billingErr, setBillingErr] = useState('');

  async function openBillingPortal() {
    if (billingBusy) return;
    setBillingBusy(true);
    setBillingErr('');
    try {
      await onManageSubscription();
    } catch (e) {
      setBillingErr(e.message || t('err.billing'));
      setBillingBusy(false);
    }
  }

  const [avatarPreview, setAvatarPreview] = useState(profile?.avatar_url || null);
  const [avatarSavedOk, setAvatarSavedOk] = useState(false);
  const avatarInputRef = useRef(null);

  // Public profile (community) fields
  const [username, setUsername] = useState(
    profile?.username ||
    (profile?.display_name || user?.user_metadata?.display_name || '')
      .toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20)
  );
  const [bio, setBio] = useState(profile?.bio || '');
  const [isPublic, setIsPublic] = useState(!!profile?.is_public);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSavedOk, setProfileSavedOk] = useState(false);
  const [profileErr, setProfileErr] = useState('');

  // Discogs import state
  const [discogsUser, setDiscogsUser] = useState('');
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ done: 0, total: 0 });
  const [importResult, setImportResult] = useState(null);
  const [importError, setImportError] = useState('');
  const cancelImport = useRef(false);

  async function startImport() {
    const uname = discogsUser.trim();
    if (!uname || importing) return;
    if (!canImport) { onUpgrade?.(); return; }
    cancelImport.current = false;
    setImporting(true);
    setImportError('');
    setImportResult(null);
    setImportProgress({ done: 0, total: 0 });
    let totalAdded = 0, totalSkipped = 0;
    try {
      for (let page = 1; ; page++) {
        if (cancelImport.current) break;
        // The endpoint needs a bearer now: it walks the Discogs API on the
        // caller's behalf, so it checks who is asking and what they are on.
        const token = await freshAccessToken();
        const res = await fetch(`/api/discogs-import?username=${encodeURIComponent(uname)}&page=${page}`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        const data = await res.json();
        // The server disagreeing with the client gate is not an error to show
        // as text: it is the upsell, and the one case where the two can differ
        // is an admin moving the gate while somebody has the panel open.
        if (res.status === 402) { setImporting(false); onUpgrade?.(); return; }
        if (!res.ok) throw new Error(data.error || t('err.importFailed'));
        if (page === 1) setImportProgress({ done: 0, total: data.total });
        const { added, skipped } = await onAddRecordsBulk(data.records);
        totalAdded += added;
        totalSkipped += skipped;
        setImportProgress({ done: Math.min(page * 100, data.total), total: data.total });
        if (page >= data.pages) break;
      }
      if (!cancelImport.current) setImportResult({ added: totalAdded, skipped: totalSkipped });
    } catch (err) {
      setImportError(err.message);
    } finally {
      setImporting(false);
    }
  }

  // File import (CSV / text). Shared with the Import card on the home screen,
  // so both run exactly the same matching and duplicate rules.
  const {
    fileImporting, fileProgress, fileResult, fileError, fileItems,
    importFileRef, importListRef,
    resetFileImport, handleImportFile, stopImport,
    pastedList, setPastedList, importPastedList,
    fileConfirm, confirmImport,
    unmatchedCount, retryUnmatched,
    duplicateCount, confirmDedupe, removeDuplicateDrafts,
  } = useFileImport(onAddRecordsBulk, { collection, onUpdateRecord, onRemoveRecord, userId: user?.id, onReload, canImport, onUpsell: onUpgrade });

  function toggleSection(name) {
    setOpenSection(prev => prev === name ? null : name);
  }

  async function handleAvatarFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const resized = await resizeAvatar(file);
      setAvatarPreview(resized);
      setAvatarSavedOk(true);
      setTimeout(() => setAvatarSavedOk(false), 3000);
      onUpdateAvatar(resized).catch(err => setErrorMsg(err?.message || t('err.photoSync')));
    } catch (err) {
      setErrorMsg(err?.message || t('err.photo'));
    }
  }

  function removeAvatar() {
    setAvatarPreview(null);
    onUpdateAvatar(null).catch(err => setErrorMsg(err?.message || t('err.photoRemove')));
  }

  async function saveProfile() {
    setProfileErr('');
    setErrorMsg('');
    const name = displayName.trim();
    if (!name) { setProfileErr(t('acct.needName')); return; }
    const uname = username.trim().toLowerCase();
    if (uname && !/^[a-z0-9_]{3,20}$/.test(uname)) {
      setProfileErr('Username: 3-20 chars, lowercase letters, numbers, underscores.');
      return;
    }
    if (isPublic && !uname) {
      setProfileErr(t('acct.needUsername'));
      return;
    }
    setProfileSaving(true);
    try {
      await onUpdateDisplayName(name);
      await onUpdateProfile({ username: uname || undefined, bio: bio.trim(), isPublic });
      setProfileSavedOk(true);
      setTimeout(() => onClose(), 1600);
    } catch (e) {
      setProfileErr(e?.message || t('err.profile'));
    } finally {
      setProfileSaving(false);
    }
  }

  async function sendPasswordReset() {
    try {
      const { supabase } = await import('../lib/supabase.js');
      await supabase.auth.resetPasswordForEmail(user.email, { redirectTo: window.location.origin });
      setResetSent(true);
    } catch (e) {
      setErrorMsg(e?.message || t('err.reset'));
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
      onClick={onClose}>
      <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-6 max-h-[90vh] overflow-y-auto overscroll-contain"
          // 90dvh where it is supported, because a bottom sheet measured
          // in vh is measured against a viewport that includes the mobile
          // browser chrome, so it can still overflow the part you can see.
          // The class above is the fallback for anything that ignores dvh.
        style={{ maxHeight: '90dvh', background: 'rgba(var(--bg),0.97)', border: '1px solid rgba(var(--fg),0.10)', backdropFilter: 'blur(32px)', WebkitBackdropFilter: 'blur(32px)', boxShadow: '0 32px 64px rgba(0,0,0,0.5)' }}
        onClick={e => e.stopPropagation()}>

        <div className="flex items-center justify-between mb-5">
          <h2 style={{ fontSize: 20, fontWeight: 600, color: 'rgba(var(--fg),0.9)' }}>{t('acct.title')}</h2>
          <button onClick={onClose} className="text-white/30 hover:text-white/70 transition-colors"><X size={16} /></button>
        </div>

        {/* Avatar */}
        <div className="flex flex-col items-center mb-4">
          <input ref={avatarInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarFile} />
          <button
            onClick={() => avatarInputRef.current?.click()}
            className={`relative rounded-full overflow-hidden flex items-center justify-center mb-2 transition-opacity hover:opacity-80${avatarPreview ? '' : ' vv-avatar-fallback'}`}
            style={{
              width: 76, height: 76,
              border: avatarSavedOk ? '2px solid rgba(120,220,140,0.8)' : '2px solid rgba(var(--fg),0.15)',
              ...(avatarPreview ? { background: 'rgba(var(--fg),0.06)' } : {}),
              boxShadow: avatarSavedOk ? '0 0 20px -4px rgba(120,220,140,0.55)' : 'none',
              transition: 'all 0.3s',
            }}>
            {avatarPreview
              ? <img src={avatarPreview} alt={t('nav.profile')} className="w-full h-full object-cover" />
              : (() => { const SpaceIcon = spaceIconFor(profile || { id: user?.id, email: user?.email }); return <SpaceIcon size={38} weight="regular" />; })()
            }
            {avatarSavedOk && (
              <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center"
                style={{ background: 'rgba(60,190,90,0.98)', border: '2px solid rgba(20,20,28,1)' }}>
                <Check size={9} weight="bold" style={{ color: '#fff' }} />
              </div>
            )}
          </button>
          <div className="flex items-center gap-2">
            <button onClick={() => avatarInputRef.current?.click()}
              style={{ fontSize: 11, fontFamily: 'monospace', color: 'rgba(var(--fg),0.35)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, letterSpacing: '0.06em' }}>
              {avatarPreview ? t('acct.changePhoto') : t('acct.uploadPhoto')}
            </button>
            {avatarPreview && (
              <>
                <span style={{ color: 'rgba(var(--fg),0.12)', fontSize: 11 }}>|</span>
                <button onClick={removeAvatar}
                  style={{ fontSize: 11, fontFamily: 'monospace', color: 'rgba(255,100,100,0.45)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, letterSpacing: '0.06em' }}>
                  {t('common.remove')}
                </button>
              </>
            )}
          </div>
        </div>

        <p style={{ fontSize: 12, fontFamily: 'monospace', color: 'rgba(var(--fg),0.22)', marginBottom: 14, textAlign: 'center', letterSpacing: '0.04em' }}>{user.email}</p>

        {errorMsg && <p style={{ fontSize: 13, color: '#fca5a5', marginBottom: 10, fontFamily: 'monospace' }}>{errorMsg}</p>}

        {/* Plan row */}
        <div style={{ borderTop: '1px solid rgba(var(--fg),0.07)', borderBottom: '1px solid rgba(var(--fg),0.07)', paddingTop: 11, paddingBottom: 11, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 13, fontFamily: 'monospace', color: 'rgba(var(--fg),0.8)' }}>{t('acct.plan')}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, fontFamily: 'monospace', color: 'rgba(var(--fg),0.7)', letterSpacing: '0.06em', textTransform: 'capitalize' }}>{tier || 'Digger'}</span>
            {!isPaid && (
              <button onClick={onUpgrade}
                style={{ fontSize: 11, fontFamily: 'monospace', fontWeight: 500, color: 'rgba(var(--fg),0.55)', background: 'transparent', border: '1px solid rgba(var(--fg),0.18)', borderRadius: 20, padding: '3px 10px', cursor: 'pointer', letterSpacing: '0.08em', transition: 'all 0.15s' }}
                onMouseEnter={e => { e.currentTarget.style.color = 'rgba(var(--fg),0.85)'; e.currentTarget.style.borderColor = 'rgba(var(--fg),0.4)'; }}
                onMouseLeave={e => { e.currentTarget.style.color = 'rgba(var(--fg),0.55)'; e.currentTarget.style.borderColor = 'rgba(var(--fg),0.18)'; }}>
                {t('acct.upgrade')} →
              </button>
            )}
          </div>
        </div>

        {/* Accordion sections */}
        <div>

          <AccountSection label={t('acct.profile')} open={openSection === 'profile'} onToggle={() => toggleSection('profile')}>
            <label style={{ display: 'block', fontSize: 14, fontFamily: 'monospace', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'rgba(var(--fg),0.4)', marginBottom: 6 }}>{t('acct.name')}</label>
            <input
              type="text"
              value={displayName}
              onChange={e => { setDisplayName(e.target.value); setProfileSavedOk(false); setProfileErr(''); }}
              placeholder={t('acct.namePh')}
              style={{ width: '100%', padding: '8px 11px', borderRadius: 9, fontSize: 17, color: 'var(--fg-hex)', background: 'rgba(var(--fg),0.06)', border: '1px solid rgba(var(--fg),0.1)', outline: 'none', marginBottom: 12 }}
              onFocus={e => e.target.style.borderColor = 'rgba(var(--fg),0.3)'}
              onBlur={e => e.target.style.borderColor = 'rgba(var(--fg),0.1)'}
            />

            <label style={{ display: 'block', fontSize: 14, fontFamily: 'monospace', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'rgba(var(--fg),0.4)', marginBottom: 6 }}>{t('acct.username')}</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
              <span style={{ fontSize: 20, color: 'rgba(var(--fg),0.35)', fontFamily: 'monospace' }}>@</span>
              <input
                type="text"
                value={username}
                onChange={e => { setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '')); setProfileSavedOk(false); setProfileErr(''); }}
                placeholder={t('acct.usernamePh')}
                maxLength={20}
                style={{ flex: 1, padding: '8px 11px', borderRadius: 9, fontSize: 17, color: 'var(--fg-hex)', background: 'rgba(var(--fg),0.06)', border: '1px solid rgba(var(--fg),0.1)', outline: 'none', fontFamily: 'monospace' }}
                onFocus={e => e.target.style.borderColor = 'rgba(var(--fg),0.3)'}
                onBlur={e => e.target.style.borderColor = 'rgba(var(--fg),0.1)'}
              />
            </div>

            <label style={{ display: 'block', fontSize: 14, fontFamily: 'monospace', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'rgba(var(--fg),0.4)', marginBottom: 6 }}>{t('acct.bio')}</label>
            <textarea
              value={bio}
              onChange={e => { setBio(e.target.value.slice(0, 160)); setProfileSavedOk(false); setProfileErr(''); }}
              placeholder={t('acct.bioPh')}
              rows={2}
              style={{ width: '100%', padding: '8px 11px', borderRadius: 9, fontSize: 17, color: 'var(--fg-hex)', background: 'rgba(var(--fg),0.06)', border: '1px solid rgba(var(--fg),0.1)', outline: 'none', resize: 'none', marginBottom: 4 }}
              onFocus={e => e.target.style.borderColor = 'rgba(var(--fg),0.3)'}
              onBlur={e => e.target.style.borderColor = 'rgba(var(--fg),0.1)'}
            />
            <div style={{ fontSize: 12, fontFamily: 'monospace', color: 'rgba(var(--fg),0.25)', textAlign: 'right', marginBottom: 12 }}>{bio.length}/160</div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 16, color: isPublic ? 'rgba(120,220,140,0.9)' : 'rgba(var(--fg),0.7)', transition: 'color 0.2s' }}>{isPublic ? t('acct.public') : t('acct.private')}</div>
                <div style={{ fontSize: 14, fontFamily: 'monospace', color: 'rgba(var(--fg),0.3)' }}>{isPublic ? t('acct.publicSub') : t('acct.privateSub')}</div>
              </div>
              <button
                onClick={() => { setIsPublic(v => !v); setProfileSavedOk(false); setProfileErr(''); }}
                aria-label={t('acct.togglePublic')}
                style={{ position: 'relative', width: 44, height: 24, borderRadius: 12, background: isPublic ? 'rgba(120,220,140,0.45)' : 'rgba(var(--fg),0.12)', border: '1px solid rgba(var(--fg),0.15)', cursor: 'pointer', padding: 0, flexShrink: 0, transition: 'background 0.2s' }}>
                <span style={{ position: 'absolute', top: 3, left: isPublic ? 21 : 3, width: 16, height: 16, borderRadius: '50%', background: 'rgba(255,255,255,0.9)', transition: 'left 0.2s cubic-bezier(0.34,1.4,0.64,1)' }} />
              </button>
            </div>

            {profileErr && <p style={{ fontSize: 15, color: '#fca5a5', marginBottom: 10, fontFamily: 'monospace' }}>{profileErr}</p>}

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button onClick={saveProfile} disabled={profileSaving || profileSavedOk}
                style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '8px 16px', borderRadius: 9, fontSize: 16, fontWeight: 600, color: 'var(--bg-hex)', background: profileSaving ? 'rgba(var(--fg),0.3)' : profileSavedOk ? 'rgba(120,220,140,0.9)' : 'rgba(var(--fg),0.9)', border: 'none', cursor: (profileSaving || profileSavedOk) ? 'default' : 'pointer', transition: 'background 0.2s' }}>
                {profileSaving ? t('common.saving') : profileSavedOk ? (<><Check size={13} weight="bold" />{t('common.saved')}</>) : t('acct.saveProfile')}
              </button>
              {!profileSaving && !profileSavedOk && profile?.username && profile?.is_public && (
                <button onClick={() => onViewProfile?.(profile.username)}
                  style={{ fontSize: 15, fontFamily: 'monospace', color: 'rgba(var(--fg),0.45)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                  {t('acct.viewProfile')} →
                </button>
              )}
            </div>
          </AccountSection>

          <AccountLink label={t('acct.badges')} onClick={onOpenBadges} />

          <AccountSection label={t('acct.password')} open={openSection === 'password'} onToggle={() => toggleSection('password')}>
            {resetSent ? (
              <p style={{ fontSize: 16, color: '#86efac', fontFamily: 'monospace' }}>Reset link sent to {user.email}</p>
            ) : (
              <button onClick={sendPasswordReset}
                style={{ fontSize: 16, fontFamily: 'monospace', color: 'rgba(var(--fg),0.45)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                onMouseEnter={e => e.currentTarget.style.color = 'rgba(var(--fg),0.75)'}
                onMouseLeave={e => e.currentTarget.style.color = 'rgba(var(--fg),0.45)'}>
                {t('acct.sendReset')}
              </button>
            )}
          </AccountSection>

          {isPaid && (
            <AccountSection label={t('acct.billing')} open={openSection === 'billing'} onToggle={() => toggleSection('billing')}>
              <p style={{ fontSize: 15, fontFamily: 'monospace', color: 'rgba(var(--fg),0.35)', marginBottom: 12 }}>
                {t('acct.billingA')}<span style={{ color: 'rgba(var(--fg),0.6)', textTransform: 'capitalize' }}>{tier}</span> {t('acct.billingB')}
              </p>
              {billingErr && <p style={{ fontSize: 15, color: '#fca5a5', marginBottom: 10, fontFamily: 'monospace' }}>{billingErr}</p>}
              <button onClick={openBillingPortal} disabled={billingBusy}
                style={{ fontSize: 16, fontFamily: 'monospace', color: 'rgba(var(--fg),0.45)', background: 'none', border: 'none', cursor: billingBusy ? 'default' : 'pointer', padding: 0 }}
                onMouseEnter={e => { if (!billingBusy) e.currentTarget.style.color = 'rgba(var(--fg),0.75)'; }}
                onMouseLeave={e => { if (!billingBusy) e.currentTarget.style.color = 'rgba(var(--fg),0.45)'; }}>
                {billingBusy ? t('common.opening') : t('acct.manageBilling')}
              </button>
            </AccountSection>
          )}

          <AccountSection label={t('acct.export')} open={openSection === 'export'} onToggle={() => toggleSection('export')}>
            <p style={{ fontSize: 15, fontFamily: 'monospace', color: 'rgba(var(--fg),0.35)', marginBottom: 12 }}>{t('acct.exportBody')}</p>
            <div className="flex flex-wrap gap-2">
              <button onClick={onDownloadCSV}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-mono transition-all"
                style={{ background: 'rgba(var(--fg),0.07)', border: '1px solid rgba(var(--fg),0.12)', color: 'rgba(var(--fg),0.6)', cursor: 'pointer' }}
                onMouseEnter={e => { e.currentTarget.style.background = 'rgba(var(--fg),0.11)'; e.currentTarget.style.color = 'rgba(var(--fg),0.85)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'rgba(var(--fg),0.07)'; e.currentTarget.style.color = 'rgba(var(--fg),0.6)'; }}>
                <DownloadSimple size={13} />CSV
              </button>
              <button onClick={onPrintLabels}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-mono transition-all"
                style={{ background: 'rgba(var(--fg),0.07)', border: '1px solid rgba(var(--fg),0.12)', color: 'rgba(var(--fg),0.6)', cursor: 'pointer' }}
                onMouseEnter={e => { e.currentTarget.style.background = 'rgba(var(--fg),0.11)'; e.currentTarget.style.color = 'rgba(var(--fg),0.85)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'rgba(var(--fg),0.07)'; e.currentTarget.style.color = 'rgba(var(--fg),0.6)'; }}>
                <Printer size={13} />{t('acct.labels')}
              </button>
            </div>
          </AccountSection>

          <AccountSection label={t('acct.discogsImport')} open={openSection === 'discogs-import'} onToggle={() => toggleSection('discogs-import')}
            locked={!canImport} onUnlock={onUpgrade}
            lockNote={t('acct.discogsLock', { app: APP_NAME })}>
            {!importing && !importResult && (
              <>
                <p style={{ fontSize: 15, fontFamily: 'monospace', color: 'rgba(var(--fg),0.35)', marginBottom: 12 }}>
                  {t('acct.discogsBody', { app: APP_NAME })}
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={discogsUser}
                    onChange={e => { setDiscogsUser(e.target.value); setImportError(''); }}
                    onKeyDown={e => e.key === 'Enter' && startImport()}
                    placeholder={t('acct.discogsUser')}
                    style={{ flex: 1, padding: '8px 11px', borderRadius: 9, fontSize: 17, color: 'var(--fg-hex)', background: 'rgba(var(--fg),0.06)', border: '1px solid rgba(var(--fg),0.1)', outline: 'none', fontFamily: 'monospace' }}
                    onFocus={e => e.target.style.borderColor = 'rgba(var(--fg),0.3)'}
                    onBlur={e => e.target.style.borderColor = 'rgba(var(--fg),0.1)'}
                  />
                  <button onClick={startImport} disabled={!discogsUser.trim()}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 5,
                      padding: '8px 13px', borderRadius: 9, fontSize: 16, fontWeight: 600,
                      color: 'var(--bg-hex)',
                      background: discogsUser.trim() ? 'rgba(var(--fg),0.9)' : 'rgba(var(--fg),0.3)',
                      border: 'none',
                      cursor: discogsUser.trim() ? 'pointer' : 'default',
                      transition: 'background 0.2s',
                    }}>
                    <CloudArrowDown size={15} />{t('import.title')}
                  </button>
                </div>
                {importError && (
                  <p style={{ fontSize: 14, color: '#fca5a5', fontFamily: 'monospace', marginTop: 10 }}>{importError}</p>
                )}
              </>
            )}
            {importing && (
              <div>
                <div style={{ height: 6, borderRadius: 3, background: 'rgba(var(--fg),0.06)', overflow: 'hidden', marginBottom: 8 }}>
                  <div style={{
                    height: '100%',
                    borderRadius: 3,
                    background: 'rgba(var(--fg),0.35)',
                    width: importProgress.total > 0 ? `${Math.min((importProgress.done / importProgress.total) * 100, 100)}%` : '0%',
                    transition: 'width 0.3s',
                  }} />
                </div>
                <p style={{ fontSize: 14, fontFamily: 'monospace', color: 'rgba(var(--fg),0.5)', marginBottom: 10 }}>
                  {importProgress.total > 0 ? t('acct.progress', { done: importProgress.done, count: importProgress.total }) : t('common.starting')}
                </p>
                <button
                  onClick={() => { cancelImport.current = true; }}
                  style={{ fontSize: 14, fontFamily: 'monospace', color: 'rgba(var(--fg),0.4)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                  {t('common.cancel')}
                </button>
              </div>
            )}
            {!importing && importResult && (
              <div>
                <p style={{ fontSize: 15, fontFamily: 'monospace', color: 'rgba(120,220,140,0.9)', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Check size={14} weight="bold" />{t('acct.added', { count: importResult.added })}
                </p>
                {importResult.skipped > 0 && (
                  <p style={{ fontSize: 14, fontFamily: 'monospace', color: 'rgba(var(--fg),0.35)', marginBottom: 10 }}>
                    {t('acct.skipped', { count: importResult.skipped })}
                  </p>
                )}
                {importError && (
                  <p style={{ fontSize: 14, color: '#fca5a5', fontFamily: 'monospace', marginBottom: 10 }}>{importError}</p>
                )}
                <button
                  onClick={() => { setImportResult(null); setImportError(''); }}
                  style={{ fontSize: 14, fontFamily: 'monospace', color: 'rgba(var(--fg),0.4)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                  {t('acct.importAgain')}
                </button>
              </div>
            )}
          </AccountSection>

          <AccountSection label={t('acct.importList')} open={openSection === 'file-import'} onToggle={() => toggleSection('file-import')}
            locked={!canImport} onUnlock={onUpgrade}
            lockNote={t('acct.importLock')}>
            <input ref={importFileRef} type="file" accept=".csv,.txt,.tsv,text/plain,text/csv,text/tab-separated-values" className="hidden" onChange={handleImportFile} />
            {fileConfirm && !fileImporting && (
              <ImportShapeWarning
                shape={fileConfirm.shape}
                rowCount={fileConfirm.rows.length}
                onReleases={() => confirmImport('releases')}
                onAsIs={() => confirmImport('asis')}
                onCancel={resetFileImport}
              />
            )}
            {!fileImporting && !fileResult && !fileConfirm && (
              <>
                <p style={{ fontSize: 15, fontFamily: 'monospace', color: 'rgba(var(--fg),0.35)', lineHeight: 1.6, marginBottom: 12 }}>
                  {t('acct.importBody')}
                </p>
                <div style={{ borderRadius: 10, background: 'rgba(var(--fg),0.04)', border: '1px solid rgba(var(--fg),0.08)', padding: '10px 14px', marginBottom: 14 }}>
                  {[['CSV', 'artist,title'], [t('acct.text'), t('acct.textExample')]].map(([kind, example]) => (
                    <div key={kind} style={{ display: 'flex', alignItems: 'baseline', gap: 12, padding: '3px 0' }}>
                      <span style={{ fontSize: 10, letterSpacing: '0.18em', textTransform: 'uppercase', fontFamily: 'monospace', color: 'rgba(var(--fg),0.30)', width: 40, flexShrink: 0 }}>{kind}</span>
                      <span style={{ fontSize: 13, fontFamily: 'monospace', color: 'rgba(var(--fg),0.65)' }}>{example}</span>
                    </div>
                  ))}
                </div>
                {/* Paste first: on a phone, saving a file and then finding it
                    in the picker is most of the work. Same parser, same cap,
                    same tracklist check as an upload. */}
                <textarea
                  value={pastedList}
                  onChange={e => setPastedList(e.target.value)}
                  rows={5}
                  spellCheck={false}
                  aria-label={t('acct.pasteAria')}
                  placeholder={'The Adverts - The Peel Sessions\nAerosmith - Live Bootleg'}
                  style={{
                    width: '100%', boxSizing: 'border-box', resize: 'vertical',
                    padding: '10px 12px', borderRadius: 10, marginBottom: 10,
                    fontSize: 14, fontFamily: 'monospace', lineHeight: 1.6,
                    color: 'rgba(var(--fg),0.85)', background: 'rgba(var(--fg),0.04)',
                    border: '1px solid rgba(var(--fg),0.12)', outline: 'none',
                  }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <button onClick={importPastedList} disabled={!pastedList.trim()}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      padding: '8px 13px', borderRadius: 9, fontSize: 16, fontWeight: 600,
                      color: 'var(--bg-hex)',
                      background: pastedList.trim() ? 'rgba(var(--fg),0.9)' : 'rgba(var(--fg),0.25)',
                      border: 'none', cursor: pastedList.trim() ? 'pointer' : 'not-allowed',
                    }}>
                    <Rows size={15} />{t('acct.importPasted')}
                  </button>
                  <button onClick={() => importFileRef.current?.click()}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      padding: '8px 13px', borderRadius: 9, fontSize: 16,
                      color: 'rgba(var(--fg),0.7)', background: 'rgba(var(--fg),0.05)',
                      border: '1px solid rgba(var(--fg),0.12)', cursor: 'pointer',
                    }}>
                    <Upload size={15} />{t('acct.chooseFile')}
                  </button>
                </div>

                {/* A standing way back to the rows an earlier import could not
                    match. They cannot be fixed by importing the file again:
                    de-duplication keys on the Discogs id and a draft has none,
                    so a second upload would just add a second copy of each. */}
                {unmatchedCount > 0 && (
                  <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid rgba(var(--fg),0.08)' }}>
                    <p style={{ fontSize: 14, fontFamily: 'monospace', color: 'rgba(240,190,80,0.8)', marginBottom: 8, lineHeight: 1.5 }}>
                      {t('acct.neverMatched', { count: unmatchedCount })}
                      {duplicateCount > 0 && ` ${t('acct.dupesOf', { count: duplicateCount })}`}
                    </p>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button onClick={retryUnmatched}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 6,
                          padding: '8px 13px', borderRadius: 9, fontSize: 15,
                          color: 'rgba(var(--fg),0.7)', background: 'rgba(var(--fg),0.05)',
                          border: '1px solid rgba(var(--fg),0.12)', cursor: 'pointer',
                        }}>
                        <ArrowsClockwise size={15} />{t('acct.matchUnmatched')}
                      </button>
                      {/* Deleting records cannot be undone, so it asks once. */}
                      {duplicateCount > 0 && (
                        <button onClick={removeDuplicateDrafts}
                          style={{
                            display: 'flex', alignItems: 'center', gap: 6,
                            padding: '8px 13px', borderRadius: 9, fontSize: 15,
                            color: confirmDedupe ? '#fca5a5' : 'rgba(var(--fg),0.7)',
                            background: 'rgba(var(--fg),0.05)',
                            border: `1px solid ${confirmDedupe ? 'rgba(252,165,165,0.5)' : 'rgba(var(--fg),0.12)'}`,
                            cursor: 'pointer',
                          }}>
                          <Trash size={15} />{confirmDedupe ? t('import.dedupeConfirm', { count: duplicateCount }) : t('import.dedupe', { count: duplicateCount })}
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {fileError && (
                  <p style={{ fontSize: 14, color: '#fca5a5', fontFamily: 'monospace', marginTop: 10 }}>{fileError}</p>
                )}
              </>
            )}
            {fileImporting && (
              <div>
                <div style={{ height: 6, borderRadius: 3, background: 'rgba(var(--fg),0.06)', overflow: 'hidden', marginBottom: 8 }}>
                  <div style={{
                    height: '100%', borderRadius: 3, background: 'rgba(var(--fg),0.35)',
                    width: fileProgress.total > 0 ? `${Math.min((fileProgress.done / fileProgress.total) * 100, 100)}%` : '0%',
                    transition: 'width 0.3s',
                  }} />
                </div>
                <p style={{ fontSize: 14, fontFamily: 'monospace', color: 'rgba(var(--fg),0.5)', marginBottom: 8 }}>
                  {fileProgress.done} / {fileProgress.total} · {t('import.matched', { count: fileProgress.matched })}
                </p>
                <ImportStatusList items={fileItems} listRef={importListRef} />
                <button onClick={stopImport}
                  style={{ fontSize: 14, fontFamily: 'monospace', color: 'rgba(var(--fg),0.4)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                  {t('import.stop')}
                </button>
              </div>
            )}
            {!fileImporting && fileResult && (
              <div>
                <ImportSummary result={fileResult} total={fileProgress.total} />
                <div style={{ marginTop: 8 }}>
                  <ImportStatusList items={fileItems} listRef={importListRef} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                  <button onClick={() => { resetFileImport(); setOpenSection(null); }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      padding: '8px 16px', borderRadius: 9, fontSize: 15, fontWeight: 600,
                      color: 'var(--bg-hex)', background: 'rgba(var(--fg),0.9)',
                      border: 'none', cursor: 'pointer',
                    }}>
                    {t('common.done')}
                  </button>
                  <button onClick={() => { resetFileImport(); importFileRef.current?.click(); }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      padding: '8px 14px', borderRadius: 9, fontSize: 15,
                      color: 'rgba(var(--fg),0.6)', background: 'rgba(var(--fg),0.05)',
                      border: '1px solid rgba(var(--fg),0.1)', cursor: 'pointer',
                    }}>
                    <Upload size={14} />{t('acct.importAnother')}
                  </button>
                  {unmatchedCount > 0 && (
                    <button onClick={retryUnmatched}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 6,
                        padding: '8px 14px', borderRadius: 9, fontSize: 15,
                        color: 'rgba(var(--fg),0.6)', background: 'rgba(var(--fg),0.05)',
                        border: '1px solid rgba(var(--fg),0.1)', cursor: 'pointer',
                      }}>
                      <ArrowsClockwise size={14} />{t('import.matchUnmatched', { count: unmatchedCount })}
                    </button>
                  )}
                </div>
              </div>
            )}
          </AccountSection>

          <AccountSection label={t('acct.about')} open={openSection === 'about'} onToggle={() => toggleSection('about')}>
            <div style={{ fontSize: 13, fontFamily: 'monospace', color: 'rgba(var(--fg),0.45)', lineHeight: 1.6, marginBottom: 14 }}>
              {t('acct.aboutBody')}
            </div>
            <div style={{ fontSize: 11, letterSpacing: '0.22em', textTransform: 'uppercase', fontFamily: 'monospace', color: 'rgba(var(--fg),0.45)', marginBottom: 10 }}>{t('acct.how')}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
              {[
                { Icon: Camera,      title: t('how.photo'), desc: t('how.photoD') },
                { Icon: Scan,        title: t('how.identify'), desc: t('how.identifyD') },
                { Icon: Sparkle,     title: t('how.enrich'), desc: t('how.enrichD') },
                { Icon: VinylRecord, title: t('how.file'), desc: t('how.fileD') },
              ].map(({ Icon, title, desc }) => (
                <div key={title} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Icon size={12} style={{ color: `rgba(${accentRGB},0.55)`, flexShrink: 0 }} />
                  <span style={{ fontSize: 13, color: 'rgba(var(--fg),0.7)', fontFamily: 'monospace', fontWeight: 600 }}>{title}</span>
                  <span style={{ fontSize: 12, color: 'rgba(var(--fg),0.32)', fontFamily: 'monospace' }}>{desc}</span>
                </div>
              ))}
            </div>
            <div style={{ fontSize: 11, fontFamily: 'monospace', color: 'rgba(var(--fg),0.35)', paddingTop: 10, borderTop: '1px solid rgba(var(--fg),0.07)' }}>{t('acct.stored')}</div>
          </AccountSection>

          {/* Appearance */}
          <div style={{ paddingTop: 14, paddingBottom: 14, borderBottom: '1px solid rgba(var(--fg),0.07)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 13, fontFamily: 'monospace', color: 'rgba(var(--fg),0.8)' }}>{t('acct.appearance')}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 14, fontFamily: 'monospace', color: 'rgba(var(--fg),0.6)', letterSpacing: '0.08em' }}>{isDark ? t('acct.dark') : t('acct.light')}</span>
              <button
                onClick={onToggleTheme}
                aria-label={isDark ? t('acct.toLight') : t('acct.toDark')}
                style={{
                  position: 'relative',
                  width: 44,
                  height: 24,
                  borderRadius: 12,
                  background: isDark ? 'rgba(var(--fg),0.10)' : 'rgba(var(--fg),0.20)',
                  border: '1px solid rgba(var(--fg),0.15)',
                  cursor: 'pointer',
                  transition: 'background 0.2s',
                  padding: 0,
                  flexShrink: 0,
                }}>
                <span style={{
                  position: 'absolute',
                  top: 3,
                  left: isDark ? 3 : 21,
                  width: 16,
                  height: 16,
                  borderRadius: '50%',
                  background: 'rgba(var(--fg),0.70)',
                  transition: 'left 0.2s cubic-bezier(0.34,1.4,0.64,1)',
                }} />
              </button>
            </div>
          </div>

          {/* Language. A native select, because on a phone it opens the
              system picker, which is the one control everybody already knows.
              Each name is written in its own language, so somebody who cannot
              read the current one can still find theirs. */}
          <div style={{ paddingTop: 14, paddingBottom: 14, borderBottom: '1px solid rgba(var(--fg),0.07)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <span style={{ fontSize: 13, fontFamily: 'monospace', color: 'rgba(var(--fg),0.8)' }}>{t('acct.language')}</span>
            <LanguageSelect />
          </div>

        </div>

        <div className="flex items-center justify-center gap-5 mt-5">
          {isAdmin && (
            <button onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 transition-all"
              style={{ fontSize: 12, fontFamily: 'monospace', color: 'rgba(251,191,36,0.55)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, letterSpacing: '0.06em' }}
              onMouseEnter={e => { e.currentTarget.style.color = 'rgba(251,191,36,0.9)'; }}
              onMouseLeave={e => { e.currentTarget.style.color = 'rgba(251,191,36,0.55)'; }}>
              <Crown size={11} />{t('acct.admin')}
            </button>
          )}
          {isAdmin && <span style={{ color: 'rgba(var(--fg),0.12)', fontSize: 12 }}>|</span>}
          <button onClick={onSignOut}
            className="inline-flex items-center gap-1.5 transition-all"
            style={{ fontSize: 12, fontFamily: 'monospace', color: 'rgba(var(--fg),0.6)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, letterSpacing: '0.06em' }}
            onMouseEnter={e => { e.currentTarget.style.color = 'rgba(239,100,100,0.75)'; }}
            onMouseLeave={e => { e.currentTarget.style.color = 'rgba(var(--fg),0.6)'; }}>
            <SignOut size={11} />{t('acct.signOut')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ----- CrateManagerModal -----------------------------------------------------

// eslint-disable-next-line no-unused-vars -- built, not yet routed to.
function CrateManagerModal({ crates, onClose, onRename, onDelete, crateColors = {}, onSetColor }) {
  const [editingName, setEditingName] = useState(null);
  const [newName, setNewName] = useState("");

  const commitRename = () => {
    if (newName.trim() && newName.trim() !== editingName) onRename(editingName, newName.trim());
    setEditingName(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(10px)" }} onClick={onClose}>
      <div className="w-full max-w-sm rounded-3xl p-6" style={{ background: "rgba(var(--bg),0.99)", border: "1px solid rgba(var(--fg),0.08)" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-[14px] tracking-[0.3em] uppercase font-mono text-white/60">{t('crates.manager')}</h3>
          <button onClick={onClose} className="w-7 h-7 rounded-full flex items-center justify-center transition-all" style={{ border: "1px solid rgba(var(--fg),0.08)", color: "rgba(var(--fg),0.40)" }}><X size={13} /></button>
        </div>
        {crates.length === 0 && <p className="text-white/30 text-sm font-mono text-center py-4">{t('crates.none')}</p>}
        <div className="space-y-2">
          {crates.map((crate) => {
            const activeColor = crateColors[crate] || null;
            return (
              <div key={crate} className="rounded-xl overflow-hidden" style={{ background: "rgba(var(--fg),0.025)", border: `1px solid ${activeColor ? activeColor + '44' : 'rgba(var(--fg),0.06)'}`, boxShadow: activeColor ? `0 0 16px -6px ${activeColor}55` : 'none' }}>
                <div className="flex items-center gap-2.5 p-3">
                  <RotatingCube color={activeColor || 'rgba(var(--fg),0.35)'} size={10} />
                  {editingName === crate ? (
                    <input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") commitRename(); if (e.key === "Escape") setEditingName(null); }} className="flex-1 rounded-lg px-3 py-1 text-[11px] font-mono outline-none" style={{ background: "rgba(var(--fg),0.07)", border: "1px solid rgba(var(--fg),0.14)" }} />
                  ) : (
                    <span className="flex-1 text-[11px] font-mono" style={{ color: 'rgba(var(--fg),0.70)' }}>{crate}</span>
                  )}
                  {editingName === crate ? (
                    <button onClick={commitRename} className="w-7 h-7 rounded-full flex items-center justify-center transition-all text-white/50 hover:text-white/90"><Check size={12} weight="bold" /></button>
                  ) : (
                    <button onClick={() => { setEditingName(crate); setNewName(crate); }} className="w-7 h-7 rounded-full flex items-center justify-center transition-all text-white/25 hover:text-white/60"><PencilSimple size={12} /></button>
                  )}
                  <button onClick={() => { if (window.confirm(`Delete the "${crate}" crate? Records in this crate will not be deleted.`)) onDelete(crate); }} className="w-7 h-7 rounded-full flex items-center justify-center transition-all" style={{ color: "rgba(220,100,100,0.4)" }}><Trash size={12} /></button>
                </div>
                {/* Colour picker — only shown when editing this crate */}
                {editingName === crate && (
                  <div className="flex items-center gap-2 px-3 pb-3 pt-0 flex-wrap">
                    <span className="text-[11px] tracking-[0.18em] uppercase font-mono text-white/20 mr-1">{t('crates.colour')}</span>
                    {CRATE_PALETTE.map(({ id, hex }) => {
                      const isActive = activeColor === hex;
                      return (
                        <button key={id} onClick={() => onSetColor(crate, isActive ? null : hex)}
                          title={id}
                          style={{
                            width: 14, height: 14, borderRadius: '50%', flexShrink: 0,
                            background: hex,
                            border: isActive ? '2px solid rgba(var(--fg),0.85)' : '1.5px solid rgba(var(--fg),0.12)',
                            boxShadow: isActive ? `0 0 8px ${hex}` : 'none',
                            transition: 'all 0.15s',
                            transform: isActive ? 'scale(1.2)' : 'scale(1)',
                          }}
                        />
                      );
                    })}
                    {activeColor && (
                      <button onClick={() => onSetColor(crate, null)}
                        className="text-[11px] font-mono tracking-wide ml-1 transition-all"
                        style={{ color: 'rgba(var(--fg),0.22)', borderBottom: '1px solid rgba(var(--fg),0.10)', lineHeight: '1.1' }}>
                        clear
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ----- SmartCratesModal ------------------------------------------------------

function SmartCratesModal({ collection, onUpdate, onClose, crateColors = {}, onSetColor, onApplied, mode = 'full', existingCrates = [] }) {
  const [loading, setLoading] = useState(true);
  const [crates, setCrates] = useState(null);
  const [error, setError] = useState(null);

  // What we are actually sending. An unfiled run touches only records in no
  // crate at all, so anything the user filed by hand is left exactly as it is.
  // Frozen on mount: the collection prop changes as records are applied, and a
  // moving target would make the coverage line lie.
  const [sent] = useState(() => (mode === 'unfiled' ? unfiledRecords(collection) : collection));

  useEffect(() => {
    const compact = sent.map(r => ({
      id: r.id,
      artist: r.artist,
      title: r.title,
      year: r.year,
      label: r.label,
      genres: r.genres,
    }));

    // The endpoint requires a signed-in caller, so send a fresh token.
    freshAccessToken(null).then(token => fetch('/api/smart-crates', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ records: compact, mode, existingCrates: mode === 'unfiled' ? existingCrates : [] }),
    }))
      .then(async res => {
        // Read as text first: a gateway timeout or an SPA fallback answers with
        // HTML, and calling res.json() on that throws a parse error that reads
        // like a bug rather than "the request did not get through".
        const body = await res.text();
        let data = null;
        try { data = JSON.parse(body); } catch { /* not JSON */ }
        if (!res.ok) {
          if (res.status === 401) throw new Error(t('err.session'));
          if (res.status === 503) throw new Error(t('err.busyShort'));
          throw new Error(data?.error || (res.status === 504
            ? t('err.smartSlow')
            : t('err.sortCode', { status: res.status })));
        }
        if (!data) throw new Error(t('err.unreadable'));
        return data;
      })
      .then(data => {
        // Never trust the shape into render: a non-array here used to take the
        // whole app down with the generic crash screen, because .map is not a
        // function on an object.
        const list = Array.isArray(data.crates) ? data.crates : [];
        setCrates(list.filter(c => c && typeof c.name === 'string').map(c => ({
          name: c.name,
          description: typeof c.description === 'string' ? c.description : '',
          ids: Array.isArray(c.ids) ? c.ids.filter(id => typeof id === 'string') : [],
        })));
        setLoading(false);
      })
      .catch(err => { setError(err.message || t('err.sortFailed')); setLoading(false); });
  }, []);

  const apply = () => {
    const updates = {};
    for (const crate of (crates || [])) {
      for (const id of (crate.ids || [])) {
        if (!updates[id]) updates[id] = [];
        updates[id].push(crate.name);
      }
    }
    for (const [id, newCrateNames] of Object.entries(updates)) {
      const record = collection.find(r => r.id === id);
      if (!record) continue;
      const merged = [...new Set([...(record.crates || []), ...newCrateNames])];
      onUpdate(id, { ...record, crates: merged });
    }
    // Distribute palette colors across new crates in order
    if (onSetColor) {
      let colorIdx = 0;
      for (const crate of (crates || [])) {
        if (!crateColors[crate.name]) {
          onSetColor(crate.name, CRATE_PALETTE[colorIdx % CRATE_PALETTE.length].hex);
          colorIdx++;
        }
      }
    }
    // Descriptions travel with the names: the next unfiled run needs them to
    // file accurately into a crate it did not create.
    onApplied?.((crates || []).map(c => ({ name: c.name, description: c.description || '' })), mode);
    onClose();
  };

  const { filed, total, unfiled } = coverage(crates || [], sent);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(10px)" }} onClick={onClose}>
      <div className="w-full max-w-md rounded-3xl p-6 flex flex-col" style={{ background: "rgba(var(--bg),0.99)", border: "1px solid rgba(var(--fg),0.08)", maxHeight: "85vh" }} onClick={e => e.stopPropagation()}>

        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <Sparkle size={14} style={{ color: "rgba(var(--fg),0.45)" }} />
            <h3 className="text-[14px] tracking-[0.3em] uppercase font-mono" style={{ color: "rgba(var(--fg),0.6)" }}>{t('smart.title')}</h3>
          </div>
          <button onClick={onClose} aria-label={t('common.close')} className="w-7 h-7 rounded-full flex items-center justify-center" style={{ border: "1px solid rgba(var(--fg),0.08)", color: "rgba(var(--fg),0.40)" }}><X size={13} /></button>
        </div>

        {loading && (
          <div className="flex flex-col items-center justify-center py-14 gap-5">
            <div className="w-10 h-10 rounded-full animate-spin" style={{ border: "2.5px solid rgba(var(--fg),0.07)", borderTopColor: "rgba(var(--fg),0.55)" }} />
            <div className="text-[13px] font-mono tracking-wide" style={{ color: "rgba(var(--fg),0.35)" }}>
              {mode === 'unfiled' ? t('smart.filing', { count: sent.length }) : t('smart.sorting')}
            </div>
          </div>
        )}

        {!loading && error && (
          <div className="py-8 text-center">
            <p className="text-sm font-mono" style={{ color: "rgba(220,100,100,0.7)" }}>{error}</p>
          </div>
        )}

        {!loading && !error && crates && crates.length === 0 && (
          <div className="py-8 text-center">
            <p className="text-[13px] font-mono leading-relaxed" style={{ color: "rgba(var(--fg),0.45)" }}>
              {t('smart.nothing')}
            </p>
          </div>
        )}

        {!loading && crates && crates.length > 0 && (
          <>
            {/* Coverage, said out loud. Claude is told to leave a record alone
                rather than force it, so a shortfall is normal, but silence here
                reads as "it missed some". */}
            <p className="text-[12px] font-mono mb-3 leading-relaxed" style={{ color: "rgba(var(--fg),0.45)" }}>
              {t('smart.filed', { filed, count: total })}
              {unfiled > 0 && ` ${t('smart.leftUnfiled', { count: unfiled })}`}
            </p>
            <div className="overflow-y-auto flex-1 space-y-2 pr-0.5" style={{ minHeight: 0 }}>
              {crates.map((crate, i) => (
                <div key={i} className="rounded-xl p-3.5" style={{ background: "rgba(var(--fg),0.03)", border: "1px solid rgba(var(--fg),0.07)" }}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[13px] font-mono" style={{ color: "rgba(var(--fg),0.75)" }}>{crate.name}</span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-full" style={{ background: "rgba(var(--fg),0.07)", color: "rgba(var(--fg),0.4)" }}>{(crate.ids || []).length}</span>
                  </div>
                  {crate.description && <p className="text-[12px] leading-snug" style={{ color: "rgba(var(--fg),0.35)" }}>{crate.description}</p>}
                </div>
              ))}
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={apply} className="flex-1 py-2.5 rounded-2xl text-[13px] font-mono transition-all" style={{ background: "rgba(var(--fg),0.08)", color: "rgba(var(--fg),0.75)", border: "1px solid rgba(var(--fg),0.12)" }}>
                {t('smart.apply', { count: crates.length })}
              </button>
              <button onClick={onClose} className="px-5 py-2.5 rounded-2xl text-[13px] font-mono" style={{ color: "rgba(var(--fg),0.35)", border: "1px solid rgba(var(--fg),0.08)" }}>
                {t('smart.discard')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ----- CratesTabView ---------------------------------------------------------

function CratesTabView({ collection, allCrates, onUpdate, onRename, onDelete, crateColors, onSetColor, onSmartCratesApplied, smartCrateNames = [], smartCrateMeta = [], onOpenCrate, canSmartCrates = true, onUpsell }) {
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  const [smartMode, setSmartMode] = useState(null); // null = closed, 'full' | 'unfiled'
  const [editingName, setEditingName] = useState(null);
  const [newName, setNewName] = useState("");

  const commitRename = () => {
    if (newName.trim() && newName.trim() !== editingName) onRename(editingName, newName.trim());
    setEditingName(null);
  };

  // Two separate reasons the button can be unavailable, and they need
  // different words: a collection too small to sort, and a tier that does not
  // include sorting. Collapsing them into one disabled state tells a Selector
  // prospect nothing about why.
  const gated = !canSmartCrates;
  const canScan = collection.length >= 2;
  // Once a collection has been sorted once, the usual job is a handful of new
  // scans, not a re-think of the whole shelf. Filing those becomes the default
  // action and the full re-sort steps back.
  const sorted = smartCrateNames.length > 0;
  const unfiledCount = unfiledRecords(collection).length;

  const btnStyle = (enabled) => ({
    border: "none",
    color: enabled ? "#000" : "rgba(var(--fg),0.25)",
    background: enabled ? "#C9FF00" : "rgba(var(--fg),0.06)",
    cursor: enabled ? "pointer" : "not-allowed",
  });

  return (
    <div className="pt-2 max-w-sm">
      {/* Smart Crates */}
      <div className="mb-6 pb-6" style={{ borderBottom: '1px solid rgba(var(--fg),0.07)' }}>
        <div className="flex items-center gap-1.5 mb-2">
          <Sparkle size={12} style={{ color: "rgba(var(--fg),0.45)", flexShrink: 0 }} />
          <span className="text-[11px] tracking-[0.2em] uppercase font-mono" style={{ color: "rgba(var(--fg),0.45)" }}>{t('smart.title')}</span>
        </div>
        <p className="text-[12px] font-mono mb-3" style={{ color: "rgba(var(--fg),0.45)" }}>
          AI sorts your collection into crates by sound, era and scene.
        </p>
        {!sorted ? (
          <button
            onClick={() => { if (gated) { onUpsell?.(); return; } if (canScan) setSmartMode('full'); }}
            disabled={!gated && !canScan}
            className="inline-flex items-center gap-2 text-[13px] font-mono transition-all px-4 py-2.5 rounded-2xl"
            style={btnStyle(gated || canScan)}
            onMouseEnter={e => { if (gated || canScan) e.currentTarget.style.background = '#d8ff33'; }}
            onMouseLeave={e => { if (gated || canScan) e.currentTarget.style.background = '#C9FF00'; }}
          >
            {gated && <LockSimple size={12} weight="fill" />}
            {gated ? t('smart.gated') : t('smart.sortMine')}
          </button>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => { if (gated) { onUpsell?.(); return; } if (unfiledCount > 0) setSmartMode('unfiled'); }}
                disabled={!gated && unfiledCount === 0}
                className="text-[13px] font-mono transition-all px-4 py-2.5 rounded-2xl"
                style={btnStyle(unfiledCount > 0)}
                onMouseEnter={e => { if (unfiledCount > 0) e.currentTarget.style.background = '#d8ff33'; }}
                onMouseLeave={e => { if (unfiledCount > 0) e.currentTarget.style.background = '#C9FF00'; }}
              >
                {unfiledCount > 0 ? t('smart.sortUnfiled', { count: unfiledCount }) : t('smart.allFiled')}
              </button>
              <button
                onClick={() => {
                  if (!canScan) return;
                  if (window.confirm('Re-sort the whole collection? Crates already on your records stay put, and the suggestions list is rebuilt from scratch.')) setSmartMode('full');
                }}
                disabled={!canScan}
                className="text-[13px] font-mono transition-all px-4 py-2.5 rounded-2xl"
                style={{ background: 'transparent', border: '1px solid rgba(var(--fg),0.14)', color: canScan ? 'rgba(var(--fg),0.55)' : 'rgba(var(--fg),0.25)', cursor: canScan ? 'pointer' : 'not-allowed' }}
              >
                {t('smart.resort')}
              </button>
            </div>
            <p className="text-[11px] font-mono mt-2.5 leading-relaxed" style={{ color: "rgba(var(--fg),0.38)" }}>
              {t('smart.explain')}
            </p>
          </>
        )}
      </div>

      {/* Crate list */}
      {allCrates.length > 0 && (
        <div className="flex items-center gap-1.5 mb-3">
          <Wrench size={12} style={{ color: "rgba(var(--fg),0.45)", flexShrink: 0 }} />
          <span className="text-[11px] tracking-[0.2em] uppercase font-mono" style={{ color: "rgba(var(--fg),0.45)" }}>{t('crates.edit')}</span>
        </div>
      )}
      {allCrates.length === 0 ? (
        <p className="text-[13px] font-mono" style={{ color: "rgba(var(--fg),0.25)" }}>{t('crates.noneHint')}</p>
      ) : (
        <div className="space-y-2">
          {allCrates.map((crate) => {
            const activeColor = crateColors[crate] || null;
            const crateCount = collection.filter(r => (r.crates || []).includes(crate)).length;
            // In light mode a crate that has been given a colour wears it: the
            // whole lozenge fills with that colour as a gradient. While the row
            // is being edited it drops back to plain, so the colour swatches
            // stay readable against it.
            const filled = isLight && !!activeColor && editingName !== crate;
            const ink = filled ? contrastInk(activeColor) : null;
            const inkFade = (a) => (ink === '#ffffff' ? `rgba(255,255,255,${a})` : `rgba(8,8,12,${a})`);
            return (
              <div key={crate} className={`rounded-xl overflow-hidden${filled ? ' vv-crate-glass' : ''}`}
                style={filled
                  ? { '--crate': activeColor, '--crate-deep': shade(activeColor, 0.26), '--crate-shadow': `${activeColor}88` }
                  : { background: "rgba(var(--fg),0.025)", border: `1px solid ${activeColor ? activeColor + '33' : 'rgba(var(--fg),0.07)'}`, boxShadow: activeColor ? `0 0 20px -6px ${activeColor}66` : 'none' }}>
                <div className="flex items-center gap-3 px-3.5 py-3">
                  {/* Solid colour circle. Redundant once the row itself is the
                      colour, so it steps aside. */}
                  {!filled && (
                    <span style={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, background: activeColor || 'rgba(var(--fg),0.28)', display: 'inline-block' }} />
                  )}
                  {editingName === crate ? (
                    <input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") commitRename(); if (e.key === "Escape") setEditingName(null); }} className="flex-1 rounded-lg px-3 py-1 text-[13px] font-mono outline-none" style={{ background: "rgba(var(--fg),0.07)", border: "1px solid rgba(var(--fg),0.14)" }} />
                  ) : (
                    <div className="flex-1 flex items-baseline gap-2 min-w-0">
                      <span className="text-[13px] font-mono truncate" style={{ color: filled ? ink : 'rgba(var(--fg),0.80)', fontWeight: filled ? 600 : 400 }}>{crate}</span>
                      <span className="text-[11px] font-mono flex-shrink-0" style={{ color: filled ? inkFade(0.6) : 'rgba(var(--fg),0.28)' }}>{crateCount}</span>
                    </div>
                  )}
                  {editingName !== crate && (
                    <button onClick={() => onOpenCrate?.(crate)} title={`Open "${crate}" in Collection`} className="w-8 h-8 rounded-full flex items-center justify-center transition-all" style={{ color: filled ? ink : (activeColor || 'rgba(var(--fg),0.45)') }} onMouseEnter={e => e.currentTarget.style.opacity = '0.7'} onMouseLeave={e => e.currentTarget.style.opacity = '1'}><ArrowUpRight size={14} weight="bold" /></button>
                  )}
                  {editingName === crate ? (
                    <button onClick={commitRename} className="w-8 h-8 rounded-full flex items-center justify-center transition-all" style={{ color: 'rgba(var(--fg),0.55)' }} onMouseEnter={e => e.currentTarget.style.color='rgba(var(--fg),0.9)'} onMouseLeave={e => e.currentTarget.style.color='rgba(var(--fg),0.55)'}><Check size={12} weight="bold" /></button>
                  ) : (
                    <button onClick={() => { setEditingName(crate); setNewName(crate); }} className="w-8 h-8 rounded-full flex items-center justify-center transition-all" style={{ color: filled ? inkFade(0.75) : 'rgba(var(--fg),0.35)' }} onMouseEnter={e => { e.currentTarget.style.color = filled ? ink : 'rgba(var(--fg),0.75)'; }} onMouseLeave={e => { e.currentTarget.style.color = filled ? inkFade(0.75) : 'rgba(var(--fg),0.35)'; }}><PencilSimple size={13} /></button>
                  )}
                  <button onClick={() => { if (window.confirm(`Delete the "${crate}" crate? Records in this crate will not be deleted.`)) onDelete(crate); }} className="w-8 h-8 rounded-full flex items-center justify-center transition-all" style={{ color: filled ? inkFade(0.55) : "rgba(220,100,100,0.35)" }} onMouseEnter={e => { e.currentTarget.style.color = filled ? ink : 'rgba(220,100,100,0.75)'; }} onMouseLeave={e => { e.currentTarget.style.color = filled ? inkFade(0.55) : 'rgba(220,100,100,0.35)'; }}><Trash size={13} /></button>
                </div>
                {editingName === crate && (
                  <div className="flex items-center gap-2 px-3 pb-3 pt-0 flex-wrap">
                    <span className="text-[11px] tracking-[0.18em] uppercase font-mono text-white/20 mr-1">{t('crates.colour')}</span>
                    {CRATE_PALETTE.map(({ id, hex }) => {
                      const isActive = activeColor === hex;
                      return (
                        <button key={id} onClick={() => onSetColor(crate, isActive ? null : hex)} title={id}
                          style={{ width: 14, height: 14, borderRadius: '50%', flexShrink: 0, background: hex, border: isActive ? '2px solid rgba(var(--fg),0.85)' : '1.5px solid rgba(var(--fg),0.12)', boxShadow: isActive ? `0 0 8px ${hex}` : 'none', transition: 'all 0.15s', transform: isActive ? 'scale(1.2)' : 'scale(1)' }}
                        />
                      );
                    })}
                    {activeColor && (
                      <button onClick={() => onSetColor(crate, null)} className="text-[11px] font-mono tracking-wide ml-1 transition-all" style={{ color: 'rgba(var(--fg),0.22)', borderBottom: '1px solid rgba(var(--fg),0.10)', lineHeight: '1.1' }}>{t('crates.clear')}</button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {smartMode && <SmartCratesModal collection={collection} onUpdate={onUpdate} onClose={() => setSmartMode(null)} crateColors={crateColors} onSetColor={onSetColor} onApplied={onSmartCratesApplied} mode={smartMode} existingCrates={smartCrateMeta} />}
    </div>
  );
}

// ----- BatchView -------------------------------------------------------------

function BatchView({ queue, processing, onResolve, onBatch, onStop, accentRGB, onSignOut }) {
  if (queue.length === 0) {
    return (
      <div className="pt-20 flex flex-col items-center text-center max-w-sm mx-auto">
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-6" style={glassSubtle()}>
          <GridNine size={28} weight="thin" className="opacity-25" />
        </div>
        <h2 className="text-2xl mb-2 font-display">{t('batch.scanA')}<span className="italic">{t('batch.batch')}</span>{t('batch.scanB')}</h2>
        <p className="text-white/35 text-sm mb-6 leading-relaxed">{t('batch.body')}</p>
        <label className="cursor-pointer px-5 py-2.5 rounded-full text-sm font-mono transition-all" style={{ border: "1px solid rgba(var(--fg),0.14)", color: "rgba(var(--fg),0.55)", background: "rgba(var(--fg),0.03)" }}>
          {t('batch.choose')}
          <input type="file" accept="image/*" multiple onChange={(e) => e.target.files?.length && onBatch(e.target.files)} className="hidden" />
        </label>
      </div>
    );
  }

  const done = queue.filter((i) => i.status === "complete").length;
  const needsReview = queue.filter((i) => i.status === "disambiguation");

  const statusIcon = (s) => {
    if (s === "complete") return <Check size={15} weight="bold" className="text-green-400" />;
    if (s === "error") return <X size={15} weight="bold" className="text-red-400/70" />;
    if (s === "processing") return <div className="w-4 h-4 rounded-full border-2 animate-spin" style={{ borderColor: `rgba(${accentRGB},0.3)`, borderTopColor: `rgb(${accentRGB})` }} />;
    if (s === "disambiguation") return <Sparkle size={15} weight="fill" className="text-yellow-400" />;
    return <div className="w-4 h-4 rounded-full" style={{ border: "1.5px solid rgba(var(--fg),0.15)" }} />;
  };

  return (
    <div className="pt-6 md:pt-10">
      <div className="flex items-center gap-3 mb-6">
        <h2 className="text-2xl font-display">{t('batch.progA')}<span className="italic">{t('batch.batch')}</span>{t('batch.progB')}</h2>
        <span className="text-[14px] font-mono text-white/35">{t('batch.saved', { done, total: queue.length })}</span>
        {processing && <div className="w-4 h-4 rounded-full border-2 animate-spin" style={{ borderColor: `rgba(${accentRGB},0.25)`, borderTopColor: `rgb(${accentRGB})` }} />}
        {processing && onStop && (
          <button onClick={onStop} className="ml-auto inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[13px] font-mono transition-all hover:opacity-80" style={{ border: "1px solid rgba(var(--fg),0.12)", color: "rgba(var(--fg),0.5)", background: "rgba(var(--fg),0.03)" }}>
            <X size={11} />{t('batch.stop')}
          </button>
        )}
      </div>

      {queue.some((i) => i.status === "error" && i.errorMsg === t('err.session')) && (
        <div className="mb-5 p-4 rounded-2xl" style={{ background: "rgba(202,254,4,0.05)", border: "1px solid rgba(202,254,4,0.22)" }}>
          <div className="text-[13px] tracking-[0.2em] uppercase mb-1 font-mono" style={{ color: "rgba(202,254,4,0.7)" }}>{t('batch.expired')}</div>
          <p className="text-sm text-white/40 mb-3">{t('batch.expiredBody')}</p>
          <button onClick={onSignOut} className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-mono font-semibold transition-all hover:opacity-85" style={{ background: "#cafe04", color: "#08080c", border: "none" }}>
            <SignOut size={12} weight="bold" />{t('batch.signOutNow')}
          </button>
        </div>
      )}

      {needsReview.length > 0 && (
        <div className="mb-5 p-4 rounded-2xl" style={{ background: "rgba(240,190,80,0.05)", border: "1px solid rgba(240,190,80,0.18)" }}>
          <div className="text-[13px] tracking-[0.2em] uppercase text-yellow-400/60 mb-1 font-mono">{t('batch.needing', { count: needsReview.length })}</div>
          <p className="text-sm text-white/40">{t('batch.scroll')}</p>
        </div>
      )}

      <div className="space-y-2.5">
        {queue.map((item, idx) => (
          <div key={idx} className="rounded-2xl overflow-hidden" style={glassSubtle()}>
            <div className="flex items-center gap-4 p-4">
              <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0" style={{ border: "1px solid rgba(var(--fg),0.06)" }}>
                {item.imageUrl ? <img src={item.imageUrl} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" /> : <div className="w-full h-full bg-white/[0.03]" />}
              </div>
              <div className="flex-1 min-w-0">
                {item.release ? (
                  <>
                    <div className="text-sm font-display truncate text-white/80">{item.release.artist} — {item.release.title}</div>
                    <div className="text-[13px] text-white/35 font-mono">{item.release.catalogNumber || item.release.label || ""}</div>
                  </>
                ) : item.status === "disambiguation" ? (
                  <div className="text-sm text-yellow-400/70 font-mono">{t('batch.multiple')}</div>
                ) : item.status === "error" ? (
                  <div className="text-sm text-red-400/60 font-mono truncate">{item.errorMsg || t('common.error')}</div>
                ) : (
                  <div className="text-sm text-white/35 font-mono capitalize">{t(`batch.st.${item.status}`)}</div>
                )}
              </div>
              {statusIcon(item.status)}
            </div>
            {item.status === "disambiguation" && item.candidates && (
              <div className="px-4 pb-4">
                <div className="text-[13px] tracking-[0.2em] uppercase text-white/25 mb-2 font-mono">{t('batch.pick')}</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {item.candidates.map((c) => (
                    <button key={c.id} onClick={() => onResolve(idx, c)} className="text-left p-2.5 rounded-xl text-[14px] transition-all hover:bg-white/5" style={{ border: "1px solid rgba(var(--fg),0.07)" }}>
                      <div className="font-mono text-white/65 truncate">{c.artist}</div>
                      <div className="text-white/40 truncate">{c.recordTitle}</div>
                      <div className="text-white/22 font-mono text-[13px]">{c.catalogNumber} {c.year}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ----- StatsView -------------------------------------------------------------

function StatCard({ label, target, suffix = '', ready }) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!ready) return;
    let raf;
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min((now - start) / 750, 1);
      const eased = 1 - Math.pow(1 - p, 4);
      setVal(Math.round(eased * target));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ready]);

  return (
    <div style={{ padding: '14px 18px', borderRadius: 16, background: 'rgba(var(--fg),0.04)', border: '1px solid rgba(var(--fg),0.09)' }}>
      <div style={{ fontSize: 12, fontFamily: 'monospace', letterSpacing: '0.22em', textTransform: 'uppercase', color: 'rgba(var(--fg),0.35)', marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 37, fontFamily: 'monospace', color: 'rgba(var(--fg),0.88)', lineHeight: 1 }}>{val}{suffix}</div>
    </div>
  );
}

function StatsView({ collection, accentRGB, onExplore, onOpenCrate }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  if (collection.length === 0) {
    return (
      <div className="pt-20 flex flex-col items-center text-center max-w-sm mx-auto" style={{ animation: "fadeUp 0.5s ease-out" }}>
        <ChartBar size={36} weight="thin" className="opacity-20 mb-4" />
        <p className="text-white/30 text-sm font-mono">{t('stats.empty')}</p>
      </div>
    );
  }

  const total = collection.length;
  const allCratesSet = [...new Set(collection.flatMap(r => r.crates || []))];
  const totalCrates = allCratesSet.length;
  const identifiedCount = collection.filter(r => r.identified).length;
  const gradedCount = collection.filter(r => r.mediaCondition || r.sleeveCondition).length;
  const pctIdentified = Math.round(identifiedCount / total * 100);
  const pctGraded = Math.round(gradedCount / total * 100);

  const genreCounts = {};
  collection.forEach(r => (r.genres || []).forEach(g => { genreCounts[g] = (genreCounts[g] || 0) + 1; }));
  const topGenres = Object.entries(genreCounts).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const maxGenre = topGenres[0]?.[1] || 1;

  // Shared with the filter these bars open, so a bar reading 42 can never
  // open onto 39 records.
  const decadeCounts = tallyDecades(collection);
  const maxDecade = Math.max(...Object.values(decadeCounts), 1);

  const labelCounts = {};
  collection.forEach(r => { if (r.label) labelCounts[r.label] = (labelCounts[r.label] || 0) + 1; });
  const topLabels = Object.entries(labelCounts).sort((a, b) => b[1] - a[1]).slice(0, 8);

  const crateSizes = allCratesSet
    .map(c => ({ name: c, count: collection.filter(r => (r.crates || []).includes(c)).length }))
    .sort((a, b) => b.count - a.count);

  const barColors = PALETTE_RGB;

  const barTrack = { flex: 1, position: 'relative', height: 18, borderRadius: 4, background: 'rgba(var(--fg),0.06)', border: '1px solid rgba(var(--fg),0.08)', overflow: 'hidden' };
  const barFill = (pct, colorIdx = 0, delay = 0) => {
    const c = barColors[colorIdx % barColors.length];
    return {
      position: 'absolute', top: 0, left: 0, bottom: 0, borderRadius: 4,
      width: ready ? `${pct * 100}%` : '0%',
      transition: `width 0.6s cubic-bezier(0.4,0,0.2,1) ${delay}s`,
      background: `linear-gradient(to bottom, rgba(${c},0.85) 0%, rgba(${c},0.55) 55%, rgba(${c},0.45) 100%)`,
      boxShadow: `inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -1px 0 rgba(0,0,0,0.12), 0 1px 4px rgba(${c},0.35)`,
      border: `1px solid rgba(${c},0.30)`,
    };
  };

  return (
    <div className="pt-8 md:pt-12 space-y-5 max-w-2xl" style={{ animation: "fadeUp 0.5s ease-out" }}>
      <div className="text-[13px] tracking-[0.35em] uppercase mb-2 text-white/25 font-mono">{t('stats.title')}</div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label={t('stats.records')}    target={total}         suffix=""  ready={ready} />
        <StatCard label={t('coll.crates')}     target={totalCrates}   suffix=""  ready={ready} />
        <StatCard label={t('stats.identified')} target={pctIdentified} suffix="%" ready={ready} />
        <StatCard label={t('stats.graded')}     target={pctGraded}     suffix="%" ready={ready} />
      </div>

      {topGenres.length > 0 && (
        <GlassSection title={t('stats.genres')} accentRGB={accentRGB}>
          <div className="space-y-2.5">
            {topGenres.map(([genre, count], i) => (
              <button key={genre} onClick={() => onExplore?.({ kind: 'genre', value: genre })}
                title={`Open the ${count} ${genre} records`}
                className="w-full transition-all hover:opacity-80 active:scale-[0.99]"
                style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'none', border: 'none', padding: 0, cursor: onExplore ? 'pointer' : 'default', textAlign: 'left' }}>
                <div style={{ width: 76, fontSize: 14, fontFamily: 'monospace', color: 'rgba(var(--fg),0.55)', flexShrink: 0, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{genre}</div>
                <div style={barTrack}>
                  <div style={barFill(count / maxGenre, i, i * 0.04)} />
                </div>
                <div style={{ width: 24, fontSize: 14, fontFamily: 'monospace', color: 'rgba(var(--fg),0.35)', textAlign: 'right', flexShrink: 0 }}>{count}</div>
              </button>
            ))}
          </div>
        </GlassSection>
      )}

      {Object.values(decadeCounts).some(v => v > 0) && (
        <GlassSection title={t('stats.decade')} accentRGB={accentRGB}>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 96 }}>
            {Object.entries(decadeCounts).map(([decade, count], i) => {
              const c = barColors[i % barColors.length];
              return (
                // An empty decade has nothing to open, so it stays inert.
                <button key={decade} disabled={!count}
                  onClick={() => count && onExplore?.({ kind: 'decade', value: decade })}
                  title={count ? t('stats.openDecade', { count, decade }) : undefined}
                  className={count ? 'transition-all hover:opacity-80 active:scale-[0.98]' : undefined}
                  style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, background: 'none', border: 'none', padding: 0, cursor: count && onExplore ? 'pointer' : 'default' }}>
                  <div style={{ fontSize: 12, fontFamily: 'monospace', color: 'rgba(var(--fg),0.40)' }}>{count || ''}</div>
                  <div style={{ width: '100%', borderRadius: '4px 4px 0 0', background: 'rgba(var(--fg),0.05)', border: '1px solid rgba(var(--fg),0.08)', borderBottom: 'none', position: 'relative', overflow: 'hidden', height: 64 }}>
                    <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, borderRadius: '3px 3px 0 0', height: ready ? `${(count / maxDecade) * 100}%` : '0%', transition: `height 0.6s cubic-bezier(0.4,0,0.2,1) ${i * 0.06}s`, background: `linear-gradient(to top, rgba(${c},0.80) 0%, rgba(${c},0.60) 50%, rgba(${c},0.85) 100%)`, boxShadow: `inset 1px 0 0 rgba(255,255,255,0.22), inset -1px 0 0 rgba(0,0,0,0.08), inset 0 2px 0 rgba(255,255,255,0.18), 0 0 8px rgba(${c},0.25)`, border: `1px solid rgba(${c},0.28)`, borderBottom: 'none' }} />
                  </div>
                  <div style={{ fontSize: 12, fontFamily: 'monospace', color: 'rgba(var(--fg),0.28)' }}>{decade}</div>
                </button>
              );
            })}
          </div>
        </GlassSection>
      )}

      {topLabels.length > 0 && (
        <GlassSection title={t('stats.labels')} accentRGB={accentRGB}>
          <div className="space-y-2.5">
            {topLabels.map(([label, count], i) => (
              <button key={label} onClick={() => onExplore?.({ kind: 'label', value: label })}
                title={`Open the ${count} records on ${label}`}
                className="w-full transition-all hover:opacity-80 active:scale-[0.99]"
                style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'none', border: 'none', padding: 0, cursor: onExplore ? 'pointer' : 'default', textAlign: 'left' }}>
                <div style={{ width: 76, fontSize: 14, fontFamily: 'monospace', color: 'rgba(var(--fg),0.55)', flexShrink: 0, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{label}</div>
                <div style={barTrack}>
                  <div style={barFill(count / (topLabels[0]?.[1] || 1), i, i * 0.04)} />
                </div>
                <div style={{ width: 24, fontSize: 14, fontFamily: 'monospace', color: 'rgba(var(--fg),0.35)', textAlign: 'right', flexShrink: 0 }}>{count}</div>
              </button>
            ))}
          </div>
        </GlassSection>
      )}

      {crateSizes.length > 0 && (
        <GlassSection title={t('coll.crates')} accentRGB={accentRGB}>
          <div className="flex flex-wrap gap-2">
            {/* A crate opens the crate filter that already exists, rather than
                a second mechanism that happens to look the same. */}
            {crateSizes.map(({ name, count }) => (
              <button key={name} onClick={() => onOpenCrate?.(name)}
                title={`Open the ${name} crate (${count} records)`}
                className="transition-all hover:opacity-80 active:scale-[0.98]"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 20, background: 'rgba(var(--fg),0.04)', border: '1px solid rgba(var(--fg),0.10)', cursor: onOpenCrate ? 'pointer' : 'default' }}>
                <span style={{ fontSize: 15, fontFamily: 'monospace', color: 'rgba(var(--fg),0.62)' }}>{name}</span>
                <span style={{ fontSize: 14, fontFamily: 'monospace', color: 'rgba(var(--fg),0.32)' }}>{count}</span>
              </button>
            ))}
          </div>
        </GlassSection>
      )}
    </div>
  );
}

// ----- AboutView -------------------------------------------------------------

// The walkthrough, as a carousel, at the top of About.
//
// Same card the user met on first run, so About opens on something already
// familiar rather than re-explaining the product in different words. It is a
// carousel rather than a sequence here: it wraps at both ends, every step is
// reachable from the rail, and there is no Skip, because nothing is being
// skipped.
function AboutWalkthrough() {
  const steps = WALKTHROUGH_STEPS;
  const [step, setStep] = useState(0);
  const go = (i) => setStep((i + steps.length) % steps.length);
  // Back and Next were a footer pair inside the card, which spent the card's
  // one filled element on "Next" and left the panel bottom-heavy. They are now
  // chevrons flanking the panel: navigation sits outside the thing being
  // navigated, and the card ends on its own progress rail.
  //
  // They carry the mascot's ground rather than the card's keyline, so this is
  // the one screen where acid is spent twice -- which is what stops them
  // reading as part of the panel. The disc is the only other filled thing.
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  const chevron = {
    background: isLight ? '#08080c' : ACID,
    color: isLight ? '#ffffff' : '#08080c',
    border: 'none',
    cursor: 'pointer',
  };

  return (
    <div className="flex justify-center mb-12 md:mb-14">
      {/* A plain block, deliberately: the card's own top margin collapses
          through it, so this box is exactly the card's box and top-1/2 is the
          card's true centre rather than the centre of the disc's overhang. */}
      <div className="relative w-full max-w-sm">
        <WalkthroughCard index={step} steps={steps} onSelect={go} />
        {[[-1, CaretLeft, t('walk.prev')], [1, CaretRight, t('walk.next')]].map(([dir, Icon, label]) => (
          <button
            key={label}
            type="button"
            onClick={() => go(step + dir)}
            aria-label={label}
            // Outside the card where there is room; straddling its edge where
            // there is not. At 360 the card would be down to 224px wide if
            // these kept their own column, which is narrower than the body
            // copy can take. Half-overlapping sits them inside the card's own
            // px-7 padding, so they never touch the text.
            className={'absolute top-1/2 -translate-y-1/2 w-11 h-11 rounded-full '
              + 'flex items-center justify-center transition-transform hover:scale-105 '
              + (dir < 0 ? 'left-[-22px] sm:left-[-56px]' : 'right-[-22px] sm:right-[-56px]')}
            style={chevron}
          >
            <Icon size={20} weight="bold" />
          </button>
        ))}
      </div>
    </div>
  );
}

function AboutView({ accentRGB }) {
  const [showDemo, setShowDemo] = useState(false);
  return (
    <div className="pt-8 md:pt-14 max-w-2xl" style={{ animation: "fadeUp 0.5s ease-out" }}>
      <ReelPill onClick={() => setShowDemo(true)} label={t('reel.watch')} icon={Play} size="sm"
        className="mb-6" style={{ boxShadow: 'none' }} />
      {showDemo && <DemoReel mode="demo" onDone={() => setShowDemo(false)} />}
      <AboutWalkthrough />

      <div className="text-[13px] tracking-[0.35em] uppercase mb-5 text-white/25 font-mono">{t('acct.about')}</div>
      <h2 className="text-4xl md:text-5xl leading-[0.95] mb-8 font-display tracking-tight">
        {t('about.headA')}<br />
        <span className="text-white/35 italic">{t('about.headB')}</span>
      </h2>

      <div className="space-y-8">
        <div className="space-y-4 text-white/55 leading-relaxed text-[19px]">
          <p>
            {t('about.p1', { app: APP_NAME })}
          </p>
          <p>
            {t('about.p2')}
          </p>
          <p>
            {t('about.p3', { app: APP_NAME })}
          </p>
        </div>

        <div className="pt-2 border-t border-white/[0.06] text-[14px] text-white/20 font-mono leading-relaxed">
          {t('about.stored')}
        </div>
      </div>
    </div>
  );
}

// ----- DisambiguationView ----------------------------------------------------

function DisambiguationView({ candidates, vision, imageUrl, accentRGB, onPick, onManual }) {
  return (
    <div className="pt-8 md:pt-12" style={{ animation: "fadeUp 0.5s ease-out" }}>
      <div className="mb-10">
        <div className="text-[13px] tracking-[0.3em] uppercase text-white/30 mb-4 font-mono">{t('batch.multiple')}</div>
        <h2 className="text-4xl md:text-5xl leading-[1.02] mb-3 font-display tracking-tight"><span className="italic">{t('dis.pick')}</span></h2>
        {vision && (
          <p className="text-white/35 text-sm font-mono">
            {t('dis.readAs')} <span className="text-white/60">{vision.artist}{vision.title ? ` — ${vision.title}` : ""}</span>
            {vision.catalogNumber && <span className="text-white/30"> · {vision.catalogNumber}</span>}
          </p>
        )}
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {candidates.map((candidate, i) => (
          <CandidateCard key={candidate.id} candidate={candidate} index={i} accentRGB={accentRGB} onPick={onPick} />
        ))}
      </div>
      {onManual && (
        <div className="flex justify-center mt-10">
          <button onClick={onManual} className="inline-flex items-center gap-2 text-[14px] font-mono px-5 py-2.5 rounded-full transition-all hover:opacity-80"
            style={{ border: "1px solid rgba(var(--fg),0.12)", color: "rgba(var(--fg),0.55)", background: "rgba(var(--fg),0.03)" }}>
            <MagnifyingGlass size={13} />{t('dis.none')}
          </button>
        </div>
      )}
    </div>
  );
}

// Single pressing/result card, shared by disambiguation and manual search.
function CandidateCard({ candidate, index = 0, accentRGB, onPick }) {
  return (
    <button onClick={() => onPick(candidate)} className="text-left rounded-2xl overflow-hidden transition-all group relative" style={{ ...glassSubtle(), animation: `fadeUp 0.35s ease-out ${index * 0.06}s both` }}>
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" style={{ background: `linear-gradient(135deg, rgba(${accentRGB},0.08), transparent)` }} />
      <div className="relative aspect-square overflow-hidden">
        {candidate.coverUrl ? (
          <img src={candidate.coverUrl} alt={candidate.recordTitle || candidate.artist} loading="lazy" decoding="async" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
        ) : (
          <div className="w-full h-full flex items-center justify-center" style={{ background: `rgba(${accentRGB},0.05)` }}><VinylRecord size={40} weight="thin" className="opacity-15" /></div>
        )}
        <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(to top, rgba(0,0,0,0.5) 0%, transparent 50%)" }} />
      </div>
      <div className="relative p-4">
        {/* Country is the field that tells a UK pressing from a German one,
            which for a lot of records is the whole question. The flag makes it
            findable at a glance instead of a word among three. */}
        <div className="text-[13px] tracking-[0.18em] uppercase text-white/35 mb-1.5 font-mono">{[candidate.year, countryLabel(candidate.country), candidate.format].filter(Boolean).join(" · ")}</div>
        <div className="text-sm leading-snug mb-2 font-display">
          {candidate.artist && <span className="italic text-white/80">{candidate.artist}</span>}
          {candidate.artist && candidate.recordTitle && <span className="text-white/25"> / </span>}
          <span className="text-white/60">{candidate.recordTitle || candidate.artist}</span>
        </div>
        <div className="flex flex-wrap gap-x-2 gap-y-0.5">
          {candidate.label && <span className="text-[13px] text-white/40 font-mono">{candidate.label}</span>}
          {candidate.catalogNumber && <span className="text-[13px] text-white/25 font-mono">{candidate.catalogNumber}</span>}
        </div>
      </div>
    </button>
  );
}

// Manual fallback when a scan can't be read or none of the pressings match:
// the user types whatever they can read off the label and we search Discogs.
function ManualSearchView({ initial, accentRGB, onPick, onCancel, priorSearch, onResults }) {
  // priorSearch is what this screen last returned. Coming back to it after
  // picking the wrong pressing must show the same list, not an empty form.
  const [artist, setArtist] = useState(priorSearch?.query?.artist ?? initial?.artist ?? "");
  const [title, setTitle] = useState(priorSearch?.query?.title ?? initial?.title ?? "");
  const [catno, setCatno] = useState(priorSearch?.query?.catno ?? initial?.catalogNumber ?? "");
  const [country, setCountry] = useState(priorSearch?.query?.country ?? "");
  const [results, setResults] = useState(priorSearch?.list ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Country alone is not a search: it narrows one, it cannot be one.
  const canSearch = !!(artist.trim() || title.trim() || catno.trim());

  const runSearch = async (e) => {
    e?.preventDefault();
    if (!canSearch || loading) return;
    setLoading(true);
    setError(null);
    setResults(null);
    try {
      const res = await fetch('/api/discogs-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ artist: artist.trim(), title: title.trim(), catalogNumber: catno.trim(), country: country.trim() }),
      });
      const data = await res.json();
      // A failed search must never masquerade as "no matches" -- rate limits
      // and Discogs hiccups were being shown as not-found.
      if (!res.ok) throw new Error(data.error || t('err.searchCode', { status: res.status }));
      const matches = data.matches || [];
      setResults(matches);
      // Hand the list up so "Back to results" can return to it.
      onResults?.(matches, { artist: artist.trim(), title: title.trim(), catno: catno.trim(), country: country.trim() });
    } catch (err) {
      setError(t('err.search', { message: err.message }));
    }
    setLoading(false);
  };

  const fieldStyle = { background: "rgba(var(--fg),0.04)", border: "1px solid rgba(var(--fg),0.10)" };

  return (
    <div className="pt-8 md:pt-12 max-w-2xl mx-auto" style={{ animation: "fadeUp 0.4s ease-out" }}>
      {/* The way out, at the top where it cannot scroll away. The only escape
          from this screen used to be a ghost "Cancel" inside the form, which
          disappears above the fold as soon as results render, so a search that
          found nothing useful left no visible way back to the home screen. */}
      <button type="button" onClick={onCancel}
        className="inline-flex items-center gap-2 mb-6 px-4 py-2 rounded-full text-[13px] tracking-[0.1em] uppercase font-mono transition-colors"
        style={{ background: 'rgba(var(--fg),0.05)', border: '1px solid rgba(var(--fg),0.12)', color: 'rgba(var(--fg),0.6)', cursor: 'pointer' }}>
        <CaretLeft size={13} weight="bold" />
        {t('common.home')}
      </button>
      <div className="mb-8">
        <div className="text-[13px] tracking-[0.3em] uppercase text-white/30 mb-4 font-mono">{t('manual.eyebrow')}</div>
        <h2 className="text-4xl md:text-5xl leading-[1.02] mb-3 font-display tracking-tight"><span className="italic">{t('manual.title')}</span></h2>
        <p className="text-white/35 text-sm font-mono">{t('manual.body')}</p>
      </div>

      <form onSubmit={runSearch} className="flex flex-col gap-3 mb-8">
        <div className="flex flex-col gap-1.5">
          <label className="text-[12px] tracking-[0.2em] uppercase text-white/35 font-mono">{t('sort.artist')}</label>
          <input value={artist} onChange={(e) => setArtist(e.target.value)} placeholder={t('manual.egArtist')} autoFocus
            className="w-full rounded-full px-4 py-2.5 text-[15px] font-mono text-white/75 placeholder-white/25 outline-none transition-all" style={fieldStyle} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-[12px] tracking-[0.2em] uppercase text-white/35 font-mono">{t('manual.titleLabel')}</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('manual.egTitle')}
            className="w-full rounded-full px-4 py-2.5 text-[15px] font-mono text-white/75 placeholder-white/25 outline-none transition-all" style={fieldStyle} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-[12px] tracking-[0.2em] uppercase text-white/35 font-mono">{t('manual.catno')} <span className="text-white/20">{t('common.optional')}</span></label>
          <input value={catno} onChange={(e) => setCatno(e.target.value)} placeholder={t('manual.egCatno')}
            {...CODE_INPUT_PROPS}
            className="w-full rounded-full px-4 py-2.5 text-[15px] font-mono text-white/75 placeholder-white/25 outline-none transition-all" style={fieldStyle} />
        </div>
        {/* Country separates a UK pressing from a German one. The suggestions
            are Discogs' own spellings, commonest first, because "United
            Kingdom" instead of "UK" narrows the search to nothing. Still a
            free text field: a country not on the list is still searchable. */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[12px] tracking-[0.2em] uppercase text-white/35 font-mono">{t('list.country')} <span className="text-white/20">{t('common.optional')}</span></label>
          <input value={country} onChange={(e) => setCountry(e.target.value)} placeholder={t('manual.egCountry')}
            list="vv-discogs-countries" autoComplete="off"
            className="w-full rounded-full px-4 py-2.5 text-[15px] font-mono text-white/75 placeholder-white/25 outline-none transition-all" style={fieldStyle} />
          <datalist id="vv-discogs-countries">
            {DISCOGS_COUNTRIES.map(c => <option key={c} value={c} />)}
          </datalist>
        </div>
        <div className="flex items-center gap-3 mt-2">
          <button type="submit" disabled={!canSearch || loading}
            className="vv-search-btn inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-[14px] tracking-[0.1em] uppercase font-mono transition-all disabled:opacity-40">
            <MagnifyingGlass size={14} weight="bold" />{loading ? t('common.searching') : t('rec.searchDiscogs')}
          </button>
          <button type="button" onClick={onCancel}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-[14px] tracking-[0.1em] uppercase font-mono transition-colors"
            style={{ background: 'transparent', border: '1px solid rgba(var(--fg),0.14)', color: 'rgba(var(--fg),0.55)', cursor: 'pointer' }}>
            {t('common.cancel')}
          </button>
        </div>
      </form>

      {error && <p className="text-[14px] font-mono text-red-300/80 mb-6">{error}</p>}

      {results && results.length === 0 && !loading && (
        <p className="text-[14px] font-mono text-white/35">{t('manual.none')}</p>
      )}

      {results && results.length > 0 && (
        <>
          <div className="text-[13px] tracking-[0.2em] uppercase text-white/30 mb-4 font-mono">{t('manual.found', { count: results.length })}</div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {results.map((candidate, i) => (
              <CandidateCard key={candidate.id} candidate={candidate} index={i} accentRGB={accentRGB} onPick={onPick} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ----- SplashScreen ------------------------------------------------------------
// Acid boot screen: a crate-mascot animation plays and the logo fades up
// while auth and the first data pull happen. The background colour matches
// the videos' own backdrop exactly (rgb 202,253,4) so the frame edge is
// invisible and the animation reads as part of the page.
const SPLASH_ACID = '#cafe04';

// Mascot animations, one picked at random on each visit so the boot screen varies.
// Clips are transparent animated WebP (not video): WebP is sRGB, so there is
// no YUV colour-range shift -- the transparent background lets the page's own
// acid show through, making a colour mismatch impossible. `dur` (seconds) is
// used to hold the splash for one full loop. Bump SPLASH_V when a clip's bytes
// change at the same path, to bust browser/CDN caches.
const SPLASH_V = '4';

// The hero: the shot that leads, and the one a person meets the product with.
// The superhero flight replaced an earlier flight clip in which the mascot read
// small and aimless; this one is staged for weight (big in frame, low camera,
// the fist leading). See public/walkthrough/BRIEFS.md for how both were made.
const SPLASH_HERO = { src: `/splash-power-flight.webp?v=${SPLASH_V}`, dur: 5 };

// The rotation INCLUDES the hero: the rocket flight, the lid and folded arms
// (splash.webp), and the walk (splash4.webp), picked at random but never the
// same one twice running. The hover (splash-power-hover.webp) was dropped from
// it, and splash2.webp and splash-flight.webp are out too; all stay in public/.
const SPLASH_CLIPS = [
  SPLASH_HERO,
  { src: `/splash.webp?v=${SPLASH_V}`, dur: 5 },
  { src: `/splash4.webp?v=${SPLASH_V}`, dur: 6 },
];

// The hero is shown when this device has not yet seen THIS hero, which is not
// the same thing as the device being new.
//
// That distinction is the whole point. Keying it off "has this device ever
// opened the app" meant every existing install skipped the hero for good: the
// rotation counter was already set on every one of them, so the one change
// whose purpose was to be seen was invisible to everybody who already used
// the app. Storing the hero's own src (the `?v=` included) instead means a
// new or changed hero reaches every device exactly once, and bumping
// SPLASH_V re-triggers it the same way it busts the cache.
const SPLASH_HERO_KEY = 'vv_splash_hero';

const splashClip = (() => {
  try {
    // vv_splash_i is the clip shown LAST, so the next pick can avoid it.
    if (localStorage.getItem(SPLASH_HERO_KEY) !== SPLASH_HERO.src) {
      localStorage.setItem(SPLASH_HERO_KEY, SPLASH_HERO.src);
      localStorage.setItem('vv_splash_i', '0');
      return SPLASH_HERO;
    }
    const n = SPLASH_CLIPS.length;
    const last = parseInt(localStorage.getItem('vv_splash_i') ?? '', 10);
    let next;
    if (last >= 0 && last < n) {
      next = Math.floor(Math.random() * (n - 1));
      if (next >= last) next += 1;              // any but the one just shown
    } else {
      next = Math.floor(Math.random() * n);
    }
    localStorage.setItem('vv_splash_i', String(next));
    return SPLASH_CLIPS[next];
  } catch {
    // No storage (private window, blocked site data). Nothing can be
    // remembered, so lead with the hero rather than always the same
    // arbitrary member of the rotation.
    return SPLASH_HERO;
  }
})();

function SplashScreen() {
  const [clip, setClip] = useState(splashClip);
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-2 overflow-hidden" style={{ background: SPLASH_ACID }}>
      <img
        // Sized on HEIGHT, not on the width the horizontal stamp used. This
        // lockup is 1.30:1 against the stamp's 2.77:1, so keeping the old
        // 300px width would have taken 230px of vertical off a 740px screen
        // and pushed the mascot into the loading pill.
        src={SCRIPT.black}
        alt={APP_NAME}
        className="w-[58vw] max-w-[270px]"
        style={{ animation: 'splashFadeUp 1.1s ease-out 0.35s both' }}
      />
      {/* The tagline, in the app's own mono eyebrow voice rather than the
          lockup's Hanken setting -- it is a line under the logo, not part of
          it, and borrowing the lockup's typography outside the lockup is how
          a wordmark stops being one. Same reasoning as the home eyebrow.

          textIndent is not decoration: letter-spacing adds its space AFTER
          the last glyph too, so the box is one full step wider than the ink
          and centring the box leaves the ink HALF a step left of true centre.
          The indent is therefore half the tracking, not all of it. Measured
          in the browser: a full step lands 1.9px to the right. */}
      <div
        className="font-mono uppercase text-[11px] sm:text-[12px] tracking-[0.34em] text-center"
        style={{
          // 0.62, not the 0.55 this started at: black on acid at 0.55 is
          // 4.28:1, under the 4.5 AA needs for text this size. 0.62 is 5.49.
          color: 'rgba(8,8,12,0.62)',
          textIndent: '0.17em',
          animation: 'splashFadeUp 0.9s ease-out 0.55s both',
        }}
      >
        {t('home.tagline')}
      </div>
      <img
        src={clip.src}
        alt=""
        className="w-[98vw] max-w-[620px]"
        // A missing or failed clip must not leave the first thing anybody
        // sees as a broken image icon. Fall back to the first of the
        // rotation, which has shipped for as long as the splash has.
        onError={() => { const alt = SPLASH_CLIPS.find(c => c.src !== clip.src); if (alt) setClip(alt); }}
        style={{ animation: 'splashFadeUp 0.7s ease-out both' }}
      />
      <div
        className="flex items-center gap-2 px-4 py-2 rounded-full mt-4"
        style={{
          background: 'rgba(0,0,0,0.06)',
          border: '1px solid rgba(0,0,0,0.14)',
          backdropFilter: 'blur(14px) saturate(160%)',
          WebkitBackdropFilter: 'blur(14px) saturate(160%)',
          boxShadow: '0 8px 24px -12px rgba(0,0,0,0.25)',
          animation: 'splashFadeUp 0.9s ease-out 0.6s both',
        }}
      >
        <div className="w-3 h-3 rounded-full border-2 animate-spin" style={{ borderColor: 'rgba(0,0,0,0.15)', borderTopColor: 'rgba(0,0,0,0.65)' }} />
        <span className="font-mono text-[11px] tracking-[0.22em] uppercase" style={{ color: 'rgba(0,0,0,0.75)' }}>{t('splash.connecting')}</span>
      </div>
    </div>
  );
}

// ----- Shared components -----------------------------------------------------

// ----- PredictiveSearch -----------------------------------------------------

function PredictiveSearch({ value, onChange, collection, accentRGB }) {
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const q = value.toLowerCase().trim();

  const suggestions = q.length < 1 ? [] : (() => {
    const seen = new Set();
    const results = [];
    const add = (label, text) => {
      const key = `${label}:${text}`;
      if (!seen.has(key) && text.toLowerCase().includes(q)) { seen.add(key); results.push({ label, text }); }
    };
    // Artists and titles first (most likely search targets), then label/catno
    for (const r of collection) {
      add(t('sort.artist'), r.artist);
      add(t('sort.title'), r.title);
    }
    for (const r of collection) {
      if (r.label) add(t('rec.label'), r.label);
      if (r.catalogNumber) add(t('rec.cat'), r.catalogNumber);
    }
    // Starts-with matches bubble to top
    results.sort((a, b) => {
      const aStarts = a.text.toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = b.text.toLowerCase().startsWith(q) ? 0 : 1;
      return aStarts - bStarts;
    });
    return results.slice(0, 8);
  })();

  const pick = (text) => { onChange(text); setOpen(false); inputRef.current?.blur(); };

  const handleKey = (e) => {
    if (!open || suggestions.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setHighlighted((h) => Math.min(h + 1, suggestions.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHighlighted((h) => Math.max(h - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); pick(suggestions[highlighted].text); }
    else if (e.key === "Escape") { setOpen(false); }
  };

  useEffect(() => { setHighlighted(0); }, [suggestions.length]);

  return (
    <div className="relative">
      <MagnifyingGlass size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/45 pointer-events-none z-10" />
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={handleKey}
        placeholder={t('coll.searchPh')}
        className="w-full rounded-full pl-8 pr-4 py-2 text-[15px] font-mono text-white/65 placeholder-white/30 outline-none transition-all"
        style={{ background: "rgba(var(--fg),0.04)", border: open && suggestions.length > 0 ? `1px solid rgba(${accentRGB},0.3)` : "1px solid rgba(var(--fg),0.08)" }}
      />
      {value && (
        <button onClick={() => { onChange(""); setOpen(false); inputRef.current?.focus(); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/25 hover:text-white/60 transition-colors">
          <X size={11} />
        </button>
      )}
      {open && suggestions.length > 0 && (
        <div ref={listRef} className="absolute top-full left-0 right-0 mt-1.5 rounded-2xl overflow-hidden z-30" style={{ background: "rgba(var(--bg),0.98)", border: "1px solid rgba(var(--fg),0.09)", boxShadow: "0 20px 50px -10px rgba(0,0,0,0.8)" }}>
          {suggestions.map((s, i) => (
            <button key={i} onMouseDown={() => pick(s.text)} className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-all"
              style={{ background: i === highlighted ? `rgba(${accentRGB},0.10)` : "transparent" }}
              onMouseEnter={() => setHighlighted(i)}>
              <span className="text-[11px] tracking-[0.18em] uppercase font-mono shrink-0" style={{ color: `rgba(${accentRGB},0.55)`, minWidth: 36 }}>{s.label}</span>
              <span className="text-[15px] font-mono text-white/70 truncate">{s.text}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ----- TracksView (group/filter individual tracks by BPM) --------------------

const BPM_SLIDER_MIN = 60;
const BPM_SLIDER_MAX = 200;
const BPM_BUCKET = 5;
// One-tap tempo ranges on the BPM panel. Named with Discogs' own style names,
// which the app keeps in English everywhere (see Languages in CLAUDE.md).
const BPM_PRESETS = [['Downtempo', 70, 100], ['House', 118, 128], ['Techno', 125, 140], ['DnB', 170, 178]];
// Read at render: the panel's lit colour is acid in dark and ink in light.
const isLightTheme = () => typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'light';

function TracksView({ collection, accentRGB, onUpdate, accessToken }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(null);
  const [search, setSearch] = useState('');
  const [range, setRange] = useState(null); // null = follow data bounds until touched
  const [crateFilter, setCrateFilter] = useState(null);
  const [crateMenuOpen, setCrateMenuOpen] = useState(false);
  const [showUnanalyzed, setShowUnanalyzed] = useState(false);
  const [detecting, setDetecting] = useState(() => new Set()); // previewUrls in flight
  const triedRef = useRef(new Set());
  const mountedRef = useRef(true);

  // Live mirrors so the detection pump and persist read fresh state without
  // becoming effect dependencies (which would restart the pump on every save
  // or token refresh).
  const collectionRef = useRef(collection);
  collectionRef.current = collection;
  const tokenRef = useRef(accessToken);
  tokenRef.current = accessToken;

  useEffect(() => () => { mountedRef.current = false; }, []);

  // Flatten every track, carrying its parent record's cover/artist/title/crates.
  const allTracks = useMemo(() => {
    const out = [];
    for (const rec of collection) {
      (rec.tracklist || []).forEach((tk, i) => {
        if (!tk || (!tk.title && !tk.position)) return;
        out.push({
          uid: `${rec.id}:${i}`,
          recordId: rec.id,
          trackIndex: i,
          // The track's own artist on a compilation, where the record artist
          // is only "Various" and would label every row identically.
          artist: tk.artist || rec.artist || '',
          recordTitle: rec.title || '',
          coverUrl: rec.coverUrl || null,
          title: tk.title || `Track ${i + 1}`,
          position: tk.position || '',
          bpm: typeof tk.bpm === 'number' ? tk.bpm : null,
          bpmConfidence: tk.bpmConfidence || null,
          key: tk.key || null,
          previewUrl: tk.previewUrl || null,
          duration: tk.duration || null,
          crates: rec.crates || [],
        });
      });
    }
    return out;
  }, [collection]);

  // Persist a detected BPM back into the record's tracklist (idempotent).
  const persistBpm = useCallback((recordId, trackIndex, bpm, source = 'waveform') => {
    const rec = collectionRef.current.find(r => r.id === recordId);
    if (!rec) return;
    const next = (rec.tracklist || []).map((tk, i) => i === trackIndex ? { ...tk, bpm, bpmSource: source } : tk);
    onUpdate?.(recordId, { tracklist: next });
  }, [onUpdate]);


  // Waveform BPM detection: runs when TracksView mounts, processes every track
  // that has a previewUrl but no BPM yet. Each URL is tried once per session.
  // Unambiguous readings persist immediately; octave-ambiguous ones (87 vs 174)
  // are batched to the arbiter afterwards. Everything resolved is reported to
  // the shared community cache.
  useEffect(() => {
    let active = true;

    const runWaveformPass = async () => {
      const CONCURRENCY = 2;
      const nextJob = () => {
        for (const rec of collectionRef.current) {
          const tl = rec.tracklist || [];
          for (let i = 0; i < tl.length; i++) {
            const tk = tl[i];
            if (tk?.previewUrl && tk.bpm == null && !triedRef.current.has(tk.previewUrl)) {
              return {
                recordId: rec.id, trackIndex: i, previewUrl: tk.previewUrl,
                genres: rec.genres || [], artist: rec.artist || '',
                title: tk.title || '', duration: tk.duration || null, year: rec.year || null,
              };
            }
          }
        }
        return null;
      };

      const ambiguous = [];
      const resolved = [];

      const worker = async () => {
        while (active) {
          const job = nextJob();
          if (!job) return;
          triedRef.current.add(job.previewUrl);
          if (mountedRef.current) setDetecting(prev => new Set(prev).add(job.previewUrl));
          let res = null;
          try { res = await detectBPM(job.previewUrl, job.genres); } catch { /* ignore */ }
          if (res?.bpm != null) {
            if (res.alt == null) {
              persistBpm(job.recordId, job.trackIndex, res.bpm);
              resolved.push({ artist: job.artist, title: job.title, duration: job.duration, bpm: res.bpm, source: 'waveform' });
            } else {
              ambiguous.push({ ...job, options: [res.bpm, res.alt] });
            }
          }
          if (mountedRef.current) setDetecting(prev => { const s = new Set(prev); s.delete(job.previewUrl); return s; });
        }
      };

      await Promise.all(Array.from({ length: CONCURRENCY }, worker));

      for (let i = 0; i < ambiguous.length && active; i += 20) {
        const batch = ambiguous.slice(i, i + 20);
        const choices = await arbitrateOctaves(batch, tokenRef.current);
        batch.forEach((job, j) => {
          const bpm = choices?.[j];
          if (bpm != null) {
            persistBpm(job.recordId, job.trackIndex, bpm, 'waveform+arbiter');
            resolved.push({ artist: job.artist, title: job.title, duration: job.duration, bpm, source: 'waveform+arbiter' });
          }
        });
      }

      for (let i = 0; i < resolved.length; i += 40) {
        reportBpmsToCache(resolved.slice(i, i + 40), tokenRef.current);
      }
    };

    runWaveformPass();

    return () => { active = false; };
  }, [persistBpm]);

  useEffect(() => () => audioRef.current?.pause(), []);

  const play = (url) => {
    if (!url) return;
    if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
    if (playing === url) { setPlaying(null); return; }
    const a = new Audio(url);
    a.preload = 'auto';
    audioRef.current = a;
    a.oncanplay = () => { if (audioRef.current === a) a.play().catch(() => {}); };
    setPlaying(url);
    a.onended = () => { setPlaying(null); audioRef.current = null; };
  };

  // Data-driven default slider bounds (snap out to nearest bucket).
  const analyzedBpms = useMemo(() => allTracks.map(tk => tk.bpm).filter(b => b != null), [allTracks]);
  const dataLo = analyzedBpms.length ? Math.max(BPM_SLIDER_MIN, Math.floor(Math.min(...analyzedBpms) / BPM_BUCKET) * BPM_BUCKET) : 110;
  const dataHi = analyzedBpms.length ? Math.min(BPM_SLIDER_MAX, Math.ceil(Math.max(...analyzedBpms) / BPM_BUCKET) * BPM_BUCKET) : 150;
  const selMin = range ? range[0] : dataLo;
  const selMax = range ? range[1] : dataHi;

  const allCrates = useMemo(() => [...new Set(collection.flatMap(r => r.crates || []))].sort(), [collection]);
  // A crate holds RECORDS (crates[] lives on the record), so filing a track
  // files the record it is on, the way a collector would pull the sleeve. The
  // menu says so. It only ever adds or removes the one name on the one record.
  const toggleRecordCrate = useCallback((recordId, name) => {
    const rec = collectionRef.current.find(r => r.id === recordId);
    if (!rec || !name) return;
    const cur = rec.crates || [];
    onUpdate?.(recordId, { crates: cur.includes(name) ? cur.filter(c => c !== name) : [...cur, name] });
  }, [onUpdate]);
  const crateTrackCounts = useMemo(() => {
    const counts = {};
    for (const tk of allTracks) for (const c of tk.crates) counts[c] = (counts[c] || 0) + 1;
    return counts;
  }, [allTracks]);

  const q = search.trim().toLowerCase();
  const matchesSearch = (tk) =>
    !q || tk.artist.toLowerCase().includes(q) || tk.title.toLowerCase().includes(q) || tk.recordTitle.toLowerCase().includes(q);
  const matchesCrate = (tk) => !crateFilter || tk.crates.includes(crateFilter);

  const analyzed = useMemo(
    () => allTracks.filter(tk => tk.bpm != null && matchesSearch(tk) && matchesCrate(tk)).sort((a, b) => a.bpm - b.bpm || a.artist.localeCompare(b.artist)),
    [allTracks, q, crateFilter],
  );
  const visible = analyzed.filter(tk => tk.bpm >= selMin && tk.bpm <= selMax);
  const unanalyzed = useMemo(() => allTracks.filter(tk => tk.bpm == null && matchesSearch(tk) && matchesCrate(tk)), [allTracks, q, crateFilter]);

  // Histogram: counts per 5-BPM bucket across the slider range.
  const histogram = useMemo(() => {
    const buckets = {};
    for (const tk of analyzed) {
      const b = Math.floor(tk.bpm / BPM_BUCKET) * BPM_BUCKET;
      buckets[b] = (buckets[b] || 0) + 1;
    }
    const bars = [];
    for (let b = BPM_SLIDER_MIN; b < BPM_SLIDER_MAX; b += BPM_BUCKET) bars.push({ low: b, count: buckets[b] || 0 });
    const max = bars.reduce((m, x) => Math.max(m, x.count), 0) || 1;
    return { bars, max };
  }, [analyzed]);

  const detectingCount = detecting.size;

  if (allTracks.length === 0) {
    return (
      <div className="px-5 md:px-10 py-20 text-center">
        <MusicNotes size={32} weight="thin" className="mx-auto mb-3 opacity-30" />
        <div className="text-white/40 text-sm font-mono">{t('tracks.empty')}</div>
      </div>
    );
  }

  // Render the analyzed list with a small divider whenever the 5-BPM band changes.
  const rows = [];
  let lastBand = null;
  for (const tk of visible) {
    const band = Math.floor(tk.bpm / BPM_BUCKET) * BPM_BUCKET;
    if (band !== lastBand) {
      lastBand = band;
      const count = visible.filter(x => Math.floor(x.bpm / BPM_BUCKET) * BPM_BUCKET === band).length;
      rows.push(
        <div key={`band-${band}`} className="flex items-baseline gap-2 px-1 pt-5 pb-1.5 sticky top-0 z-10" style={{ background: 'linear-gradient(to bottom, var(--bg-hex) 60%, transparent)' }}>
          <span className="text-[20px] font-display" style={{ color: `rgb(${accentRGB})` }}>{band}–{band + BPM_BUCKET - 1}</span>
          <span className="text-[12px] tracking-[0.18em] uppercase font-mono text-white/35">BPM · {count}</span>
        </div>
      );
    }
    rows.push(<TrackBpmRow key={tk.uid} t={tk} accentRGB={accentRGB} playing={playing} onPlay={play} detecting={detecting.has(tk.previewUrl)} allCrates={allCrates} onToggleCrate={toggleRecordCrate} />);
  }

  return (
    <div className="px-4 md:px-10 py-5 max-w-4xl mx-auto">
      {/* Header stats */}
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <div className="flex items-center gap-2">
          <Waveform size={20} weight="duotone" style={{ color: `rgb(${accentRGB})` }} />
          <h2 className="text-[15px] tracking-[0.18em] uppercase font-mono text-white/70">{t('tracks.title')}</h2>
        </div>
        <div className="text-[12px] tracking-[0.12em] uppercase font-mono text-white/35">
          {analyzed.length} analyzed · {unanalyzed.length} pending
          {detectingCount > 0 && <span style={{ color: `rgb(${accentRGB})` }}> · detecting {detectingCount}</span>}
        </div>
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <MagnifyingGlass size={15} className="absolute left-3 top-1/2 -translate-y-1/2 opacity-40" />
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={t('tracks.filterPh')}
          className="w-full pl-9 pr-3 py-2.5 rounded-xl text-[14px] font-mono outline-none"
          style={{ background: 'rgba(var(--fg),0.04)', border: '1px solid rgba(var(--fg),0.08)', color: 'rgba(var(--fg),0.85)' }}
        />
      </div>

      {/* The BPM range, drawn as a DJ mixer: each 5 BPM band is an LED ladder,
          lit inside the range; the handles are fader caps on a slotted track
          with a tick every 5 BPM; the range reads out in a display window to
          one decimal, the way a deck shows pitch. Acid in dark only: in light
          mode the lit LEDs and the window are ink. The two handles are still
          real <input type="range">s underneath, so keys and screen readers
          work exactly as they did. */}
      {(() => {
        const span = BPM_SLIDER_MAX - BPM_SLIDER_MIN;
        const pct = (v) => ((v - BPM_SLIDER_MIN) / span) * 100;
        const lit = isLightTheme() ? '#0a0a0d' : '#cafe04';
        const off = 'rgba(var(--fg),0.10)';
        const SEGS = 12;
        const presetOn = (lo, hi) => selMin === lo && selMax === hi;
        return (
          <div data-bpm-panel="" className="mb-5 rounded-2xl p-4 sm:p-5" style={{ background: 'rgba(var(--fg),0.025)', border: '1px solid rgba(var(--fg),0.08)' }}>
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div data-bpm-display="" className="inline-flex items-baseline gap-3 rounded-[10px] px-4 py-2.5 font-mono tabular-nums"
                style={{ background: isLightTheme() ? '#0a0a0d' : '#000', color: isLightTheme() ? '#ffffff' : '#cafe04', boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.6)' }}>
                <span className="text-[26px] sm:text-[30px] font-bold tracking-[0.04em] leading-none">{selMin.toFixed(1)}</span>
                <span className="opacity-50">&#8594;</span>
                <span className="text-[26px] sm:text-[30px] font-bold tracking-[0.04em] leading-none">{selMax.toFixed(1)}</span>
                <span className="text-[11px] tracking-[0.2em] opacity-60">BPM</span>
              </div>
              <div className="text-right font-mono text-[11px] tracking-[0.18em] uppercase" style={{ color: 'rgba(var(--fg),0.5)' }}>
                <div><span className="font-bold" style={{ color: 'rgb(var(--fg))' }}>{visible.length}</span> {t('tracks.inRangeLabel', { count: visible.length })}</div>
                {range && <button type="button" onClick={() => setRange(null)} className="mt-1 uppercase tracking-[0.18em] hover:opacity-80" style={{ color: 'rgba(var(--fg),0.55)' }}>{t('common.reset')}</button>}
              </div>
            </div>

            {/* LED ladders. Tapping one snaps the range to that band. */}
            <div className="flex items-end justify-between gap-[3px] mt-5" style={{ height: 112 }}>
              {histogram.bars.map(({ low, count }) => {
                const inRange = low >= selMin && low < selMax;
                const n = count ? Math.max(1, Math.round((count / histogram.max) * SEGS)) : 0;
                return (
                  <button key={low} type="button" onClick={() => setRange([low, Math.min(BPM_SLIDER_MAX, low + BPM_BUCKET)])}
                    title={`${low}-${low + BPM_BUCKET - 1} BPM · ${count}`} aria-label={`${low} to ${low + BPM_BUCKET - 1} BPM, ${count}`}
                    className="flex-1 h-full flex flex-col-reverse gap-[2px]" style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>
                    {Array.from({ length: Math.max(n, 1) }, (_, k) => (
                      <span key={k} style={{ height: 7, borderRadius: 2, flexShrink: 0,
                        background: n === 0 ? 'rgba(var(--fg),0.05)' : inRange ? lit : off,
                        boxShadow: inRange && n && !isLightTheme() ? '0 0 8px rgba(202,254,4,0.45)' : 'none' }} />
                    ))}
                  </button>
                );
              })}
            </div>

            {/* The slotted track and its two fader caps. */}
            <div className="relative mt-5" style={{ height: 40 }}>
              <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 rounded-full" style={{ height: 6, background: 'rgba(var(--fg),0.10)', boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.35)' }} />
              <div className="absolute top-1/2 -translate-y-1/2 rounded-full" style={{ height: 6, left: `${pct(selMin)}%`, right: `${100 - pct(selMax)}%`, background: lit }} />
              <input type="range" className="bpm-range bpm-fader" aria-label={t('tracks.bpmFrom')} min={BPM_SLIDER_MIN} max={BPM_SLIDER_MAX} step={1} value={selMin}
                onChange={e => { const v = Math.min(+e.target.value, selMax - 1); setRange([v, selMax]); }} />
              <input type="range" className="bpm-range bpm-fader" aria-label={t('tracks.bpmTo')} min={BPM_SLIDER_MIN} max={BPM_SLIDER_MAX} step={1} value={selMax}
                onChange={e => { const v = Math.max(+e.target.value, selMin + 1); setRange([selMin, v]); }} />
            </div>

            {/* A tick every 5 BPM, a figure every 20. */}
            <div className="relative mt-2" style={{ height: 30 }} aria-hidden="true">
              {Array.from({ length: span / 5 + 1 }, (_, k) => BPM_SLIDER_MIN + k * 5).map(v => (
                <span key={v} className="absolute top-0" style={{ left: `${pct(v)}%`, width: 1, height: v % 20 === 0 ? 12 : 6, background: 'rgb(var(--fg))', opacity: v % 20 === 0 ? 0.8 : 0.35 }} />
              ))}
              {Array.from({ length: span / 20 + 1 }, (_, k) => BPM_SLIDER_MIN + k * 20).map(v => (
                <span key={`l${v}`} className="absolute font-mono text-[10px]" style={{ top: 14, left: `${pct(v)}%`, transform: v === BPM_SLIDER_MIN ? 'none' : v === BPM_SLIDER_MAX ? 'translateX(-100%)' : 'translateX(-50%)', color: 'rgba(var(--fg),0.5)' }}>{v}</span>
              ))}
            </div>

            {/* Tempo presets: Discogs' own style names, so they stay in English. */}
            <div className="flex flex-wrap gap-2 mt-3">
              {BPM_PRESETS.map(([name, lo, hi]) => {
                const on = presetOn(lo, hi);
                return (
                  <button key={name} type="button" onClick={() => setRange([lo, hi])} aria-pressed={on}
                    className="font-mono text-[11px] tracking-[0.12em] uppercase rounded-full px-3 py-1.5 transition-all"
                    style={on ? { background: lit, color: isLightTheme() ? '#ffffff' : '#08080c', border: `1px solid ${lit}` }
                              : { background: 'transparent', color: 'rgba(var(--fg),0.6)', border: '1px solid rgba(var(--fg),0.14)' }}>
                    {name} <span style={{ opacity: 0.6 }}>{lo}-{hi}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Crate filter */}
      {allCrates.length > 0 && (
        <div className="mb-5 relative inline-block">
          {crateFilter ? (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCrateMenuOpen(o => !o)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] tracking-[0.12em] uppercase font-mono transition-all"
                style={{ background: `rgba(${accentRGB},0.15)`, border: `1px solid rgba(${accentRGB},0.32)`, color: 'rgba(var(--fg),0.90)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', boxShadow: `0 4px 16px rgba(${accentRGB},0.20)` }}>
                {crateFilter}
                {(crateTrackCounts[crateFilter] || 0) > 0 && (
                  <span style={{ minWidth: 14, height: 14, borderRadius: '50%', background: 'rgba(0,0,0,0.22)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, lineHeight: 1 }}>{crateTrackCounts[crateFilter]}</span>
                )}
              </button>
              <button onClick={() => { setCrateFilter(null); setCrateMenuOpen(false); }} className="flex items-center justify-center w-6 h-6 rounded-full transition-all" style={{ background: 'rgba(var(--fg),0.05)', border: '1px solid rgba(var(--fg),0.10)', color: 'rgba(var(--fg),0.40)' }} onMouseEnter={e => e.currentTarget.style.color='rgba(var(--fg),0.80)'} onMouseLeave={e => e.currentTarget.style.color='rgba(var(--fg),0.40)'}><X size={10} /></button>
            </div>
          ) : (
            <button onClick={() => setCrateMenuOpen(o => !o)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-[11px] tracking-[0.12em] uppercase font-mono transition-all"
              style={{ background: 'rgba(var(--fg),0.025)', border: '1px solid rgba(var(--fg),0.08)', color: 'rgba(var(--fg),0.50)' }}>
              <Stack size={13} className="opacity-60" />
              <span>{t('coll.filterCrate')}</span>
              <CaretDown size={11} className="opacity-50" style={{ transform: crateMenuOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s' }} />
            </button>
          )}
          {crateMenuOpen && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setCrateMenuOpen(false)} />
              <div className="absolute left-0 mt-1.5 z-30 rounded-2xl overflow-hidden py-1.5 max-h-[320px] overflow-y-auto" style={{ minWidth: 220, background: 'rgba(var(--bg),0.97)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)', border: '1px solid rgba(var(--fg),0.12)', boxShadow: '0 24px 60px -12px rgba(0,0,0,0.4)' }}>
                {allCrates.map(c => {
                  const active = crateFilter === c;
                  return (
                    <button key={c} onClick={() => { setCrateFilter(active ? null : c); setCrateMenuOpen(false); }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left transition-all"
                      style={{ background: active ? 'rgba(var(--fg),0.07)' : 'transparent' }}
                      onMouseEnter={e => { if (!active) e.currentTarget.style.background = 'rgba(var(--fg),0.04)'; }}
                      onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent'; }}>
                      <span style={{ width: 9, height: 9, borderRadius: '50%', flexShrink: 0, background: 'rgba(var(--fg),0.28)' }} />
                      <span className="flex-1 truncate text-[12px] tracking-[0.1em] uppercase font-mono" style={{ color: active ? 'rgba(var(--fg),0.92)' : 'rgba(var(--fg),0.62)' }}>{c}</span>
                      {active && <Check size={11} weight="bold" style={{ color: 'rgba(var(--fg),0.7)' }} />}
                      <span className="text-[11px] font-mono" style={{ color: 'rgba(var(--fg),0.30)' }}>{crateTrackCounts[c] || 0}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* Analyzed track list, grouped by band */}
      {visible.length === 0 ? (
        <div className="text-center py-10 text-white/35 text-sm font-mono">
          {analyzed.length === 0
            ? (crateFilter ? t('tracks.noneCrate', { crate: crateFilter }) : t('tracks.noneYet'))
            : t('tracks.noneRange')}
        </div>
      ) : (
        <div className="flex flex-col">{rows}</div>
      )}

      {/* Unanalyzed / pending section */}
      {unanalyzed.length > 0 && (
        <div className="mt-6">
          <button onClick={() => setShowUnanalyzed(s => !s)} className="w-full flex items-center justify-between px-1 py-2 transition-opacity hover:opacity-80">
            <span className="text-[13px] tracking-[0.16em] uppercase font-mono text-white/45">Unanalyzed · {unanalyzed.length}</span>
            <CaretDown size={13} className="opacity-50" style={{ transform: showUnanalyzed ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s' }} />
          </button>
          {showUnanalyzed && (
            <div className="flex flex-col mt-1">
              {unanalyzed.map(tk => (
                <TrackBpmRow key={tk.uid} t={tk} accentRGB={accentRGB} playing={playing} onPlay={play} detecting={detecting.has(tk.previewUrl)} allCrates={allCrates} onToggleCrate={toggleRecordCrate} />
              ))}
            </div>
          )}
        </div>
      )}

    </div>
  );
}

function TrackBpmRow({ t: trk, accentRGB, playing, onPlay, detecting, allCrates = [], onToggleCrate }) {
  const isPlaying = trk.previewUrl && playing === trk.previewUrl;
  return (
    <div className="flex items-center gap-3 px-2 py-2 rounded-xl transition-all hover:bg-white/[0.03]" style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 56px' }}>
      {/* Cover */}
      <div className="w-11 h-11 rounded-md overflow-hidden shrink-0" style={{ background: `rgba(${accentRGB},0.08)` }}>
        {trk.coverUrl
          ? <img src={trk.coverUrl} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
          : <div className="w-full h-full flex items-center justify-center"><VinylRecord size={16} weight="thin" className="opacity-25" /></div>}
      </div>

      {/* Title + artist */}
      <div className="min-w-0 flex-1">
        <div className="text-[15px] truncate font-display text-white/85">{trk.title}</div>
        <div className="text-[12px] truncate font-mono text-white/45">{trk.artist}{trk.recordTitle ? ` · ${trk.recordTitle}` : ''}</div>
      </div>

      {/* BPM */}
      <div className="text-right shrink-0 w-[52px]">
        {trk.bpm != null ? (
          <><span className={`text-[19px] font-display tabular-nums${trk.bpmConfidence === 'low' ? ' opacity-50' : ''}`} style={{ color: `rgb(${accentRGB})` }} title={trk.bpmConfidence === 'low' ? t('tracks.disagree') : undefined}>{trk.bpm}</span><span className="text-[9px] block tracking-[0.14em] uppercase font-mono text-white/30 -mt-0.5">bpm</span></>
        ) : detecting ? (
          <div className="w-3.5 h-3.5 ml-auto rounded-full border border-t-transparent animate-spin" style={{ borderColor: `rgba(${accentRGB},0.4)`, borderTopColor: 'transparent' }} />
        ) : (
          <span className="text-[11px] font-mono text-white/25">{trk.previewUrl ? '–' : t('tracks.noAudio')}</span>
        )}
      </div>

      {/* Play */}
      {/* The EQ hangs in the gap left of the button, so the BPM column keeps
          its alignment with the rows that are not playing. */}
      {trk.previewUrl ? (
        <div className="relative shrink-0 flex">
          {isPlaying && (
            <span className="absolute flex" style={{ right: 'calc(100% + 3px)', top: '50%', transform: 'translateY(-50%)' }}>
              <EqBars color={`rgb(${accentRGB})`} />
            </span>
          )}
          <button onClick={() => onPlay(trk.previewUrl)} className="rounded-full flex items-center justify-center transition-all shrink-0" style={{ width: 30, height: 30, background: isPlaying ? `rgba(${accentRGB},0.18)` : 'transparent', border: isPlaying ? `1px solid rgba(${accentRGB},0.35)` : '1px solid rgba(var(--fg),0.13)', color: isPlaying ? `rgb(${accentRGB})` : 'rgba(var(--fg),0.5)' }}>
            {isPlaying ? <Pause size={11} weight="fill" /> : <Play size={11} weight="fill" />}
          </button>
        </div>
      ) : <div className="w-[30px] shrink-0" />}

      {onToggleCrate && <CrateAdder recordId={trk.recordId} recordCrates={trk.crates} allCrates={allCrates} onToggle={onToggleCrate} />}
    </div>
  );
}

// "Add to crate" on a track row. The menu is portalled to the body and placed
// against the button: the rows use content-visibility, which contains paint,
// so a menu inside one would be clipped to the row.
function CrateAdder({ recordId, recordCrates = [], allCrates = [], onToggle }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const inCount = recordCrates.length;

  const openMenu = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const W = 260;
    const left = Math.max(8, Math.min(window.innerWidth - W - 8, r.right - W));
    const below = window.innerHeight - r.bottom > 300;
    setPos({ left, width: W, ...(below ? { top: r.bottom + 6 } : { bottom: window.innerHeight - r.top + 6 }) });
    setDraft('');
    setOpen(true);
  };
  const addNew = () => {
    const name = draft.trim();
    if (!name) return;
    if (!recordCrates.includes(name)) onToggle(recordId, name);
    setDraft('');
    setOpen(false);
  };

  return (
    <>
      {/* A plain plus. It used to carry a stack icon and a badge counting the
          crates the record was already in, which on a filed collection put a
          "1" on nearly every row and read as noise. Which crates it is in is
          in the menu (ticked) and on hover. */}
      <button ref={btnRef} type="button" onClick={() => (open ? setOpen(false) : openMenu())}
        aria-label={t('tracks.addToCrate')} aria-haspopup="menu" aria-expanded={open}
        title={inCount ? `${t('tracks.addToCrate')} (${recordCrates.join(', ')})` : t('tracks.addToCrate')}
        className="rounded-full flex items-center justify-center transition-all shrink-0"
        style={{ width: 30, height: 30, background: open ? 'rgba(var(--fg),0.08)' : 'transparent', border: '1px solid rgba(var(--fg),0.13)', color: 'rgba(var(--fg),0.6)' }}>
        <Plus size={13} weight="bold" />
      </button>
      {open && pos && createPortal(
        <>
          <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)} />
          <div role="menu" data-crate-menu="" className="fixed z-[61] rounded-2xl overflow-hidden py-1.5"
            style={{ ...pos, maxHeight: 340, overflowY: 'auto', background: 'rgba(var(--bg),0.98)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)', border: '1px solid rgba(var(--fg),0.14)', boxShadow: '0 24px 60px -12px rgba(0,0,0,0.45)' }}>
            <div className="px-3.5 pt-1.5 pb-2 font-mono text-[10px] tracking-[0.16em] uppercase" style={{ color: 'rgba(var(--fg),0.45)' }}>{t('tracks.crateNote')}</div>
            {allCrates.map(c => {
              const on = recordCrates.includes(c);
              return (
                <button key={c} type="button" role="menuitemcheckbox" aria-checked={on} onClick={() => onToggle(recordId, c)}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left transition-colors"
                  style={{ background: on ? 'rgba(var(--fg),0.07)' : 'transparent' }}>
                  <span className="flex items-center justify-center rounded-[4px] shrink-0" style={{ width: 14, height: 14, border: '1px solid rgba(var(--fg),0.4)', background: on ? 'rgb(var(--fg))' : 'transparent', color: 'rgb(var(--bg))' }}>
                    {on && <Check size={9} weight="bold" />}
                  </span>
                  <span className="flex-1 truncate font-mono text-[12px] tracking-[0.08em] uppercase" style={{ color: on ? 'rgb(var(--fg))' : 'rgba(var(--fg),0.7)' }}>{c}</span>
                </button>
              );
            })}
            <form onSubmit={e => { e.preventDefault(); addNew(); }} className="flex items-center gap-2 px-3 pt-2 mt-1" style={{ borderTop: allCrates.length ? '1px solid rgba(var(--fg),0.1)' : 'none' }}>
              <Plus size={12} style={{ color: 'rgba(var(--fg),0.5)', flexShrink: 0 }} />
              <input value={draft} onChange={e => setDraft(e.target.value)} placeholder={t('tracks.newCratePh')} aria-label={t('tracks.newCrate')} autoFocus={!allCrates.length}
                className="flex-1 min-w-0 bg-transparent outline-none font-mono text-[13px] py-1.5" style={{ color: 'rgb(var(--fg))' }} />
              <button type="submit" disabled={!draft.trim()} className="font-mono text-[11px] tracking-[0.12em] uppercase px-2.5 py-1 rounded-full"
                style={{ background: draft.trim() ? 'rgb(var(--fg))' : 'transparent', color: draft.trim() ? 'rgb(var(--bg))' : 'rgba(var(--fg),0.35)', border: '1px solid rgba(var(--fg),0.2)' }}>{t('tracks.newCrateAdd')}</button>
            </form>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}


function ConditionSelect({ label, icon, value, onChange }) {
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  const color = conditionColor(value);
  const darkColor = value === 'M' || value === 'NM' ? '40,140,55'
    : value === 'VG+' || value === 'VG' ? '140,100,10'
    : value ? '180,45,45' : null;
  const displayColor = isLight ? darkColor : color;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      {icon
        ? <span style={{ color: `rgba(var(--fg),${isLight ? 0.52 : 0.38})`, display: 'flex' }}>{icon}</span>
        : <span style={{ fontSize: 14, fontFamily: 'monospace', letterSpacing: '0.18em', textTransform: 'uppercase', color: `rgba(var(--fg),${isLight ? 0.52 : 0.30})` }}>{label}</span>
      }
      <select value={value} onChange={e => onChange(e.target.value)} style={{ background: displayColor ? `rgba(${displayColor},${isLight ? 0.10 : 0.09})` : 'rgba(var(--fg),0.04)', border: `1px solid ${displayColor ? `rgba(${displayColor},${isLight ? 0.35 : 0.28})` : 'rgba(var(--fg),0.10)'}`, color: displayColor ? `rgb(${displayColor})` : `rgba(var(--fg),${isLight ? 0.52 : 0.45})`, borderRadius: 20, padding: '3px 8px', fontSize: 16, fontFamily: 'monospace', cursor: 'pointer', outline: 'none', appearance: 'none', WebkitAppearance: 'none' }}>
        {CONDITION_GRADES.map(g => (
          <option key={g} value={g}>{g || '--'}</option>
        ))}
      </select>
    </div>
  );
}

function GlassSection({ title, subtitle, icon, accentRGB, children }) {
  return (
    <section className="rounded-2xl p-5 md:p-7" style={glass()}>
      <div className="flex items-baseline justify-between mb-5">
        <div className="flex items-center gap-2">
          {icon}
          <h3 className="text-[13px] tracking-[0.3em] uppercase font-medium font-mono text-white/60">{title}</h3>
        </div>
        {subtitle && <div className="text-[13px] tracking-[0.12em] uppercase text-white/40 font-mono">{subtitle}</div>}
      </div>
      {children}
    </section>
  );
}

function Pill({ label, value, mono }) {
  return (
    <div className="inline-flex items-baseline gap-1.5 px-2.5 py-1 rounded-full" style={{ background: "rgba(var(--fg),0.035)", border: "1px solid rgba(var(--fg),0.07)" }}>
      <span className="text-[11px] tracking-[0.2em] uppercase text-white/45 font-mono">{label}</span>
      <span className={`text-[16px] text-white/85 ${mono ? "font-mono" : ""}`}>{value}</span>
    </div>
  );
}

function ConfidenceBadge({ confidence, identified, accentRGB }) {
  const isOk = identified;
  return (
    <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] tracking-[0.2em] uppercase font-mono"
      style={{ border: `1px solid ${isOk ? `rgba(${accentRGB},0.28)` : "rgba(240,190,80,0.28)"}`, color: isOk ? `rgb(${accentRGB})` : "rgb(240,190,80)", background: "rgba(var(--fg),0.015)" }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: isOk ? `rgb(${accentRGB})` : "rgb(240,190,80)" }} />
      {isOk ? t('stats.identified') : t('conf.unverified')}
      {isOk && confidence && <span className="text-white/30">· {confidence}</span>}
    </div>
  );
}

function ErrorView({ message, onReset, onManual, onSignOut }) {
  const sessionExpired = message === t('err.session') || /session expired/i.test(message || "");
  if (sessionExpired) {
    return (
      <div className="pt-20 flex flex-col items-center text-center max-w-sm mx-auto">
        <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-5" style={{ background: "rgba(202,254,4,0.08)", border: "1px solid rgba(202,254,4,0.25)" }}>
          <SignOut size={22} weight="light" style={{ color: "#cafe04" }} />
        </div>
        <h2 className="text-2xl mb-2 font-display">{t('errv.sessionA')}<span className="italic">{t('errv.sessionB')}</span>{t('errv.sessionC')}</h2>
        <p className="text-white/35 text-sm mb-6 break-words leading-relaxed">{t('errv.sessionBody')}</p>
        <p className="text-white/50 text-sm mb-6 break-words leading-relaxed" style={{ background: 'rgba(202,254,4,0.08)', border: '1px solid rgba(202,254,4,0.25)', borderRadius: 12, padding: '10px 14px' }}>
          {t('errv.sessionSafe')}
        </p>
        <div className="flex items-center gap-2.5 flex-wrap justify-center">
          <button onClick={onSignOut} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-mono font-semibold transition-all hover:opacity-85" style={{ background: "#cafe04", color: "#08080c", border: "none" }}>
            <SignOut size={13} weight="bold" />{t('batch.signOutNow')}
          </button>
          <button onClick={onReset} className="px-5 py-2.5 rounded-full text-sm font-mono transition-all" style={{ border: "1px solid rgba(var(--fg),0.12)", color: "rgba(var(--fg),0.55)", background: "rgba(var(--fg),0.03)" }}>{t('common.notNow')}</button>
        </div>
      </div>
    );
  }
  return (
    <div className="pt-20 flex flex-col items-center text-center max-w-sm mx-auto">
      <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-5" style={{ background: "rgba(220,80,80,0.08)", border: "1px solid rgba(220,80,80,0.22)" }}>
        <X size={22} weight="light" className="text-red-300/70" />
      </div>
      <h2 className="text-2xl mb-2 font-display">{t('errv.readA')}<span className="italic">{t('errv.readB')}</span>{t('errv.readC')}</h2>
      <p className="text-white/35 text-sm mb-6 break-words leading-relaxed">{message}</p>
      <div className="flex items-center gap-2.5 flex-wrap justify-center">
        <button onClick={onReset} className="px-5 py-2.5 rounded-full text-sm font-mono transition-all" style={{ border: "1px solid rgba(var(--fg),0.12)", color: "rgba(var(--fg),0.55)", background: "rgba(var(--fg),0.03)" }}>{t('common.tryAgain')}</button>
        {onManual && (
          <button onClick={onManual} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-mono transition-all" style={{ border: `1px solid rgba(var(--fg),0.12)`, color: "rgba(var(--fg),0.7)", background: "rgba(var(--fg),0.06)" }}>
            <MagnifyingGlass size={13} />{t('errv.manual')}
          </button>
        )}
      </div>
    </div>
  );
}

// ----- TagCloud --------------------------------------------------------------

function TagCloud({ tags, genres, accentRGB }) {
  const genreSet = new Set(genres);
  return (
    <div className="flex flex-wrap gap-2">
      {tags.map((tag) => {
        const isGenre = genreSet.has(tag);
        return (
          <span
            key={tag}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[14px] font-mono"
            style={isGenre
              ? { background: `rgba(${accentRGB},0.10)`, border: `1px solid rgba(${accentRGB},0.25)`, color: `rgba(${accentRGB},0.85)` }
              : { background: "rgba(var(--fg),0.04)", border: "1px solid rgba(var(--fg),0.09)", color: "rgba(var(--fg),0.52)" }
            }
          >
            {!isGenre && <Sparkle size={9} weight="fill" style={{ opacity: 0.55 }} />}
            {tag}
          </span>
        );
      })}
    </div>
  );
}

// ----- ExploreView -----------------------------------------------------------

// eslint-disable-next-line no-unused-vars -- built, not yet routed to.
function ExploreView({ collection, accentRGB, onSelectRecord }) {
  const [selectedTag, setSelectedTag] = useState(null);

  const tagMap = new Map();
  for (const record of collection) {
    for (const tag of (record.tags || [])) {
      if (!tagMap.has(tag)) tagMap.set(tag, []);
      tagMap.get(tag).push(record);
    }
  }
  const tagEntries = [...tagMap.entries()].sort((a, b) => b[1].length - a[1].length);

  if (tagEntries.length === 0) {
    return (
      <div className="py-20 text-center text-white/25 text-sm font-mono">
        {t('explore.empty')}
      </div>
    );
  }

  if (selectedTag) {
    const records = tagMap.get(selectedTag) || [];
    return (
      <div style={{ animation: "fadeUp 0.22s ease-out" }}>
        <button onClick={() => setSelectedTag(null)} className="inline-flex items-center gap-2 mb-6 text-[14px] font-mono text-white/35 hover:text-white/65 transition-colors">
          <CaretLeft size={12} />{t('explore.all')}
        </button>
        <div className="mb-5">
          <h3 className="text-2xl font-display mb-0.5">{selectedTag}</h3>
          <div className="text-[14px] font-mono text-white/30">{t('explore.n', { count: records.length })}</div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {records.map((record) => (
            <RecordCard key={record.id} record={record} onSelect={() => onSelectRecord(record)} onRemove={() => {}} accentRGB={accentRGB} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-2.5" style={{ animation: "fadeUp 0.22s ease-out" }}>
      {tagEntries.map(([tag, records]) => (
        <button
          key={tag}
          onClick={() => setSelectedTag(tag)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-[15px] font-mono transition-all hover:scale-[1.03] active:scale-[0.97]"
          style={{ background: "rgba(var(--fg),0.04)", border: "1px solid rgba(var(--fg),0.10)", color: "rgba(var(--fg),0.65)" }}
        >
          {tag}
          <span className="text-[13px] font-mono" style={{ color: "rgba(var(--fg),0.28)" }}>{records.length}</span>
        </button>
      ))}
    </div>
  );
}

function CameraModal({ onCapture, onBarcode, onClose }) {
  const videoRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  // Measured at capture time to crop exactly what the guide frames on screen.
  const guideRef = useRef(null);
  const [flash, setFlash] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const startedRef = useRef(false);
  // Viewfinder mode: 'label' (circular guide + centre crop, catno-optimised)
  // or 'sleeve' (square corner-bracket guide + full-frame capture). Persisted
  // so the preference sticks between scans.
  const [scanMode, setScanMode] = useState(() => {
    try {
      const m = localStorage.getItem('vv_scan_mode');
      return m === 'sleeve' || m === 'barcode' ? m : 'label';
    }
    catch { return 'label'; }
  });
  const switchMode = (m) => {
    setScanMode(m);
    try { localStorage.setItem('vv_scan_mode', m); } catch { /* private mode */ }
  };

  useEffect(() => {
    let mounted = true;

    const start = async () => {
      // Guard: only ever request once per mount (defends against any double
      // invocation, which would surface a second permission prompt).
      if (startedRef.current) return;
      startedRef.current = true;

      if (!navigator.mediaDevices?.getUserMedia) {
        if (mounted) setError('Camera not supported on this browser');
        return;
      }
      try {
        // Reuse the shared session stream when it's already live -- this is what
        // keeps the permission prompt to once per session rather than once per scan.
        const stream = await acquireCameraStream();
        if (!mounted) return; // leave the shared stream alive for the next open
        const v = videoRef.current;
        if (!v) return;
        v.srcObject = stream;
        // iOS Safari needs an explicit play() call -- autoPlay + onloadedmetadata
        // alone frequently yields a permanently black frame. Awaiting play() and
        // then flipping ready avoids depending on a metadata event that may never fire.
        try { await v.play(); } catch { /* play() can reject on iOS; frames still arrive */ }
        if (mounted) setReady(true);
      } catch (err) {
        if (mounted) setError(err.name === 'NotAllowedError' ? 'Camera permission denied' : (err.message || t('cam.unavailable')));
      }
    };

    start();

    // iOS pauses (or black-frames) the stream when the tab is backgrounded -- an
    // app switch or the permission sheet itself does this. Resume on return.
    const onVisible = () => {
      if (document.visibilityState === 'visible' && videoRef.current?.srcObject) {
        videoRef.current.play().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', onVisible);
      // Detach the feed but keep the shared stream alive so the next open
      // reuses the existing grant without re-prompting. The stream is released
      // by VinylVault when the scan flow is exited (and on tab-hide / unload).
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, []);

  // Live barcode decoding. While barcode mode is open the guide region is
  // decoded on-device a few times a second; the first checksum-valid read wins
  // and fires immediately, so there is no shutter press and no upload. Every
  // result is validated, so a partial read is dropped and the next frame tried
  // (measured: failures are always no-reads, never wrong values).
  const [barcodeLocked, setBarcodeLocked] = useState(false);
  useEffect(() => {
    if (scanMode !== 'barcode' || !ready || !onBarcode) return;
    let stop = false;
    let busy = false;
    const work = document.createElement('canvas');
    setBarcodeLocked(false);

    const tick = async () => {
      if (stop || busy) return;
      const v = videoRef.current;
      const guide = guideRef.current;
      if (!v?.videoWidth || !guide) return;
      busy = true;
      try {
        // Decode only what the guide frames: smaller image, faster decode, and
        // a barcode elsewhere on the sleeve cannot hijack the scan.
        const box = v.getBoundingClientRect();
        const g = guide.getBoundingClientRect();
        const cover = Math.max(box.width / v.videoWidth, box.height / v.videoHeight);
        const originX = box.left + (box.width - v.videoWidth * cover) / 2;
        const originY = box.top + (box.height - v.videoHeight * cover) / 2;
        const sw = Math.min(g.width / cover, v.videoWidth);
        const sh = Math.min(g.height / cover, v.videoHeight);
        const sx = Math.max(0, Math.min((g.left - originX) / cover, v.videoWidth - sw));
        const sy = Math.max(0, Math.min((g.top - originY) / cover, v.videoHeight - sh));
        const scale = Math.min(1, 900 / sw);
        work.width = Math.max(1, Math.round(sw * scale));
        work.height = Math.max(1, Math.round(sh * scale));
        work.getContext('2d').drawImage(v, sx, sy, sw, sh, 0, 0, work.width, work.height);
        const code = await detectBarcode(work);
        if (code && !stop) {
          stop = true;
          setBarcodeLocked(true);
          if (navigator.vibrate) { try { navigator.vibrate(30); } catch { /* unsupported */ } }
          onBarcode(code);
        }
      } finally {
        busy = false;
      }
    };

    // Warm the decoder up front so the first frame is not the one that pays
    // for loading the WASM.
    loadBarcodeDetector().catch(() => {});
    const id = setInterval(tick, 140);
    return () => { stop = true; clearInterval(id); work.width = 0; work.height = 0; };
  }, [scanMode, ready, onBarcode]);

  const capture = () => {
    const v = videoRef.current;
    if (!v || !ready || capturing) return;
    // Guard against capturing before any frames have decoded -- iOS can report
    // ready while videoWidth is still 0, which would make a zero-size canvas.
    if (!v.videoWidth || !v.videoHeight) return;
    setCapturing(true);
    setFlash(true);
    setTimeout(() => setFlash(false), 180);
    // Cap the capture canvas: full-resolution iPhone sensors (up to ~4032x3024)
    // can spike memory enough to crash the tab. The scan pipeline downsizes again.
    const MAX = 1600;
    const canvas = document.createElement('canvas');
    if (scanMode === 'label') {
      // Centre-square crop matching the circular viewfinder: the guide occupies
      // <=82% of the smaller screen dimension and the video is object-cover, so
      // a 90%-of-min-dimension square safely contains everything inside the
      // circle while shedding background clutter -- the label fills more of the
      // frame, which directly raises OCR accuracy on the catalogue number.
      const side = Math.round(Math.min(v.videoWidth, v.videoHeight) * 0.9);
      const sx = Math.round((v.videoWidth - side) / 2);
      const sy = Math.round((v.videoHeight - side) / 2);
      const scale = Math.min(1, MAX / side);
      canvas.width = canvas.height = Math.round(side * scale);
      canvas.getContext('2d').drawImage(v, sx, sy, side, side, 0, 0, canvas.width, canvas.height);
    } else if (scanMode === 'barcode') {
      // Barcode mode: crop to exactly what the guide box frames on screen.
      //
      // The naive "fraction of the video" crop is wrong on a phone: the preview
      // is object-cover, so with a landscape stream in a portrait viewport most
      // of the frame width is off-screen. Cropping 92% of the video then
      // included a load of sleeve the user never saw, and the barcode ended up
      // a small fraction of the sent image -- the opposite of what this mode is
      // for. Mapping the guide rect through the cover transform means the
      // barcode fills the frame, which is what makes the digits readable.
      const guide = guideRef.current?.getBoundingClientRect();
      const box = v.getBoundingClientRect();
      let sx, sy, sw, sh;
      if (guide && box.width && v.videoWidth) {
        const cover = Math.max(box.width / v.videoWidth, box.height / v.videoHeight);
        // Where the (overflowing) video actually sits, in page coordinates
        const originX = box.left + (box.width - v.videoWidth * cover) / 2;
        const originY = box.top + (box.height - v.videoHeight * cover) / 2;
        // A little margin so a barcode aligned slightly outside the box survives
        const pad = 0.08;
        sw = (guide.width / cover) * (1 + pad * 2);
        sh = (guide.height / cover) * (1 + pad * 2);
        sx = (guide.left - originX) / cover - (guide.width / cover) * pad;
        sy = (guide.top - originY) / cover - (guide.height / cover) * pad;
        // Clamp inside the frame
        sw = Math.min(sw, v.videoWidth); sh = Math.min(sh, v.videoHeight);
        sx = Math.max(0, Math.min(sx, v.videoWidth - sw));
        sy = Math.max(0, Math.min(sy, v.videoHeight - sh));
      } else {
        sw = v.videoWidth; sh = Math.min(v.videoHeight, sw * 0.42);
        sx = 0; sy = (v.videoHeight - sh) / 2;
      }
      // The crop is a thin band, so its pixel area stays small even at a
      // generous width. Keep native resolution where possible: every pixel
      // across the bars is a pixel of barcode legibility.
      const BARCODE_MAX = 2200;
      const scale = Math.min(1, BARCODE_MAX / sw);
      canvas.width = Math.max(1, Math.round(sw * scale));
      canvas.height = Math.max(1, Math.round(sh * scale));
      canvas.getContext('2d').drawImage(v, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    } else {
      // Sleeve mode: full frame, as sleeves are framed loosely and Vision
      // reads layout context from the whole shot.
      const scale = Math.min(1, MAX / Math.max(v.videoWidth, v.videoHeight));
      canvas.width = Math.round(v.videoWidth * scale);
      canvas.height = Math.round(v.videoHeight * scale);
      canvas.getContext('2d').drawImage(v, 0, 0, canvas.width, canvas.height);
    }
    // Keep the shared stream alive (don't stop tracks) so batch-scanning the next
    // record reopens the camera instantly without another permission prompt.
    if (v) v.srcObject = null;
    canvas.toBlob(blob => {
      canvas.width = 0; canvas.height = 0;
      if (blob) onCapture(new File([blob], 'scan.jpg', { type: 'image/jpeg' }));
      else { setCapturing(false); setError('Capture failed, please try again'); }
    }, 'image/jpeg', 0.92);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center"
      style={{ background: '#000' }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>

      {/* Flash overlay */}
      {flash && <div className="absolute inset-0 z-20 pointer-events-none" style={{ background: 'rgba(var(--fg),0.7)', animation: 'none' }} />}

      {/* Close.
          Acid keyline, hard-coded like the shutter: the viewfinder is a dark
          video feed whatever the app theme is, so the old --fg keyline went
          near-black on black in light mode.
          Pushed below env(safe-area-inset-top) because this modal is a bare
          fixed overlay with no header of its own, so at a flat 16px it sat
          under the notch / Dynamic Island on phones that have one. */}
      <button onClick={onClose} aria-label={t('cam.close')}
        className="absolute right-4 z-30 w-10 h-10 rounded-full flex items-center justify-center transition-all active:scale-95"
        style={{
          top: 'calc(env(safe-area-inset-top, 0px) + 18px)',
          background: 'rgba(8,8,12,0.55)',
          border: '1.5px solid #cafe04',
          color: '#cafe04',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
        }}>
        <X size={18} weight="bold" />
      </button>

      {/* Video feed */}
      <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
        {/* Kept rendered (never display:none) -- iOS will not start a camera feed
            on a hidden video element, which is a common cause of the black screen.
            Fade in once the first frames arrive. */}
        <video ref={videoRef} autoPlay playsInline muted
          className="absolute inset-0 w-full h-full object-cover"
          style={{ opacity: ready ? 1 : 0, transition: 'opacity 0.25s' }} />

        {!ready && !error && (
          <div className="text-white/50 text-sm font-mono flex flex-col items-center gap-3">
            <div className="w-8 h-8 rounded-full border-2 animate-spin"
              style={{ borderColor: 'rgba(var(--fg),0.2)', borderTopColor: 'rgba(var(--fg),0.7)' }} />
            {t('cam.starting')}
          </div>
        )}

        {error && (
          <div className="flex flex-col items-center gap-5 px-8 text-center max-w-sm">
            {/* Icon */}
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center"
              style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.25)' }}>
              <Camera size={24} className="text-red-400/70" />
            </div>

            <div>
              <p className="text-white/80 text-base font-display mb-1">{t('cam.blocked')}</p>
              <p className="text-white/40 text-sm font-mono leading-relaxed">
                {error === 'Camera permission denied'
                  ? t('cam.blockedBody')
                  : error}
              </p>
            </div>

            {/* How to fix — browser-specific hint */}
            <div className="w-full rounded-xl px-4 py-3 text-left text-[15px] font-mono text-white/35 leading-relaxed"
              style={{ background: 'rgba(var(--fg),0.04)', border: '1px solid rgba(var(--fg),0.08)' }}>
              <p className="text-white/50 mb-1.5">{t('cam.allowHow')}</p>
              <p>1. {t('cam.allow1')}</p>
              <p>2. {t('cam.allow2a')} <span className="text-white/60">{t('cam.camera')}</span> {t('cam.allow2b')} <span className="text-white/60">{t('cam.allow')}</span></p>
              <p>3. {t('cam.allow3')}</p>
            </div>

            {/* Fallback: choose from library */}
            <label className="px-5 py-2.5 rounded-full text-sm font-mono text-white/70 cursor-pointer transition-all hover:text-white/90"
              style={{ border: '1px solid rgba(var(--fg),0.2)', background: 'rgba(var(--fg),0.06)' }}>
              {t('cam.library')}
              <input type="file" accept="image/*" className="hidden"
                onChange={e => { const f = e.target.files?.[0]; if (f) onCapture(f); }} />
            </label>
          </div>
        )}

        {/* Framing guide: circular viewfinder sized to the record label.
            Labels carry the densest identity data (catalogue number above
            all), so the guide steers users to fill the circle with the
            label; the capture centre-crops to match. Acid ring = brand. */}
        {ready && scanMode === 'label' && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="relative rounded-full" style={{ width: 'min(82vw, 68vh)', height: 'min(82vw, 68vh)' }}>
              {/* Dim everything outside the circle */}
              <div className="absolute inset-0 rounded-full" style={{ boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)', border: '2px solid rgba(202,254,4,0.9)' }} />
              {/* Spindle-hole hint: centre the label on the dot */}
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full" style={{ border: '2px solid rgba(202,254,4,0.55)' }} />
            </div>
          </div>
        )}
        {ready && scanMode === 'sleeve' && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="relative" style={{ width: 'min(82vw, 68vh)', height: 'min(82vw, 68vh)' }}>
              <div className="absolute inset-0" style={{ boxShadow: '0 0 0 9999px rgba(0,0,0,0.45)' }} />
              {[['top-0 left-0', 'border-t border-l'],
                ['top-0 right-0', 'border-t border-r'],
                ['bottom-0 left-0', 'border-b border-l'],
                ['bottom-0 right-0', 'border-b border-r']].map(([pos, border]) => (
                <div key={pos} className={`absolute ${pos} w-7 h-7 ${border}`}
                  style={{ borderColor: 'rgba(202,254,4,0.9)', borderWidth: 2 }} />
              ))}
            </div>
          </div>
        )}
        {/* Barcode: a wide letterbox shaped like the barcode itself, with
            corner brackets matching sleeve mode and a centre scan line.
            Deliberately empty inside: a painted stripe pattern used to sit
            here, and fake bars over a live preview of real bars is clutter
            competing with the thing being aimed at. guideRef drives the
            capture crop, so what is inside this box is exactly what gets sent. */}
        {ready && scanMode === 'barcode' && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div ref={guideRef} className="relative" style={{ width: 'min(86vw, 78vh)', height: 'min(46vw, 40vh)' }}>
              <div className="absolute inset-0 rounded-lg transition-all" style={{ boxShadow: '0 0 0 9999px rgba(0,0,0,0.6)', border: barcodeLocked ? '2px solid #cafe04' : '1px solid rgba(202,254,4,0.35)', background: barcodeLocked ? 'rgba(202,254,4,0.18)' : 'transparent' }} />
              {/* Scan line across the middle */}
              <div className="absolute left-3 right-3 top-1/2 -translate-y-1/2" style={{ height: 2, background: 'rgba(202,254,4,0.85)' }} />
              {/* Corner brackets */}
              {[['top-0 left-0', 'border-t border-l'],
                ['top-0 right-0', 'border-t border-r'],
                ['bottom-0 left-0', 'border-b border-l'],
                ['bottom-0 right-0', 'border-b border-r']].map(([pos, border]) => (
                <div key={pos} className={`absolute ${pos} w-7 h-7 ${border}`}
                  style={{ borderColor: 'rgba(202,254,4,0.95)', borderWidth: 2 }} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Capture button */}
      {ready && (
        <div className="absolute bottom-8 left-0 right-0 flex flex-col items-center gap-3 z-10">
          {/* Label / Sleeve / Barcode viewfinder toggle */}
          <div className="flex rounded-full p-1" style={{ background: 'rgba(0,0,0,0.55)', border: '1px solid rgba(255,255,255,0.15)' }}>
            {[['label', t('rec.label')], ['sleeve', t('cam.sleeve')], ['barcode', t('cam.barcode')]].map(([m, txt]) => (
              <button key={m} onClick={() => switchMode(m)}
                className="px-3.5 py-1.5 rounded-full text-[12px] font-mono uppercase tracking-[0.1em] transition-all"
                style={scanMode === m
                  ? { background: '#cafe04', color: '#08080c', fontWeight: 700 }
                  : { background: 'transparent', color: 'rgba(255,255,255,0.55)' }}>
                {txt}
              </button>
            ))}
          </div>
          <p className="text-[13px] tracking-[0.2em] uppercase font-mono px-6 text-center" style={{ color: 'rgba(202,254,4,0.85)' }}>
            {scanMode === 'label' ? t('cam.hintLabel')
              : scanMode === 'barcode' ? (barcodeLocked ? t('cam.gotIt') : t('cam.hintBarcode'))
              : t('cam.hintSleeve')}
          </p>
          <p className="text-[11px] font-mono text-white/40 px-6 text-center -mt-1.5">
            {scanMode === 'label'
              ? t('cam.subLabel')
              : scanMode === 'barcode'
              ? t('cam.subBarcode')
              : t('cam.subSleeve')}
          </p>
          {/* Always white on black, never themed: the viewfinder behind it is a
              dark video feed whatever the app theme is, so a --fg background
              turned the shutter near-black and invisible in light mode. */}
          <button onClick={capture} aria-label={t('cam.take')}
            className="w-16 h-16 rounded-full flex items-center justify-center transition-all active:scale-95"
            style={{ background: '#ffffff', border: '3px solid rgba(255,255,255,0.5)', boxShadow: '0 0 0 4px rgba(255,255,255,0.18)' }}>
            <Camera size={24} style={{ color: '#08080c' }} weight="bold" />
          </button>
        </div>
      )}
    </div>
  );
}

// ----- Label printing --------------------------------------------------------

function truncateLabelText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let tk = text;
  while (tk.length > 0 && ctx.measureText(tk + '...').width > maxWidth) tk = tk.slice(0, -1);
  return tk + '...';
}

function drawLabel(ctx, record, W, H, accentRGB) {
  const parts = (accentRGB || '200,200,200').split(',').map(Number);
  const [r, g, b] = parts;
  const accent = `rgb(${r},${g},${b})`;

  ctx.fillStyle = '#0a0a10';
  ctx.fillRect(0, 0, W, H);

  // Left accent bar
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 8, H);

  const pad = 48;
  const cx = pad + 8;
  const cw = W - cx - pad;

  // Artist
  ctx.font = 'bold 62px Georgia, serif';
  ctx.fillStyle = 'rgba(var(--fg),0.92)';
  ctx.textAlign = 'left';
  ctx.fillText(truncateLabelText(ctx, record.artist || '', cw), cx, 104);

  // Title
  ctx.font = 'italic 38px Georgia, serif';
  ctx.fillStyle = 'rgba(var(--fg),0.52)';
  ctx.fillText(truncateLabelText(ctx, record.title || '', cw), cx, 156);

  // Meta
  const meta = [record.label, record.year, record.catalogNumber].filter(Boolean).join('  ·  ');
  ctx.font = '13px monospace';
  ctx.fillStyle = 'rgba(var(--fg),0.26)';
  ctx.fillText(meta, cx, 194);

  // Divider
  ctx.strokeStyle = 'rgba(var(--fg),0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx, 216);
  ctx.lineTo(W - pad, 216);
  ctx.stroke();

  // Tracklist
  const tracks = record.tracklist || [];
  const trackH = 35;
  const startY = 240;
  const maxTracks = Math.floor((H - startY - 36) / trackH);

  tracks.slice(0, maxTracks).forEach((track, i) => {
    const y = startY + i * trackH + 20;
    const isHot = track.hot;

    ctx.font = '12px monospace';
    ctx.fillStyle = 'rgba(var(--fg),0.24)';
    ctx.textAlign = 'left';
    ctx.fillText(track.position || String(i + 1), cx, y);

    const fireX = cx + 26;
    if (isHot) {
      ctx.font = '14px serif';
      ctx.fillText('🔥', fireX, y);
    }

    const titleX = cx + 50;
    const bpmW = track.bpm ? 72 : 0;
    const maxTitleW = cw - 50 - bpmW - 8;
    ctx.font = isHot ? `bold 17px -apple-system, sans-serif` : `17px -apple-system, sans-serif`;
    ctx.fillStyle = isHot ? accent : 'rgba(var(--fg),0.78)';
    ctx.fillText(truncateLabelText(ctx, track.title || '', maxTitleW), titleX, y);

    if (track.bpm) {
      ctx.font = 'bold 13px monospace';
      ctx.fillStyle = `rgba(${r},${g},${b},0.55)`;
      ctx.textAlign = 'right';
      ctx.fillText(`${track.bpm} BPM`, W - pad, y);
      ctx.textAlign = 'left';
    }
  });

  // Branding
  ctx.font = '11px monospace';
  ctx.fillStyle = 'rgba(var(--fg),0.10)';
  ctx.textAlign = 'right';
  ctx.fillText(APP_NAME.toUpperCase(), W - pad, H - 18);
  ctx.textAlign = 'left';
}

function BatchLabelModal({ records, accentRGB, onClose }) {
  const canvasRefs = useRef([]);
  const W = 1000, H = 640;

  useEffect(() => {
    records.forEach((record, i) => {
      const canvas = canvasRefs.current[i];
      if (!canvas) return;
      canvas.width = W;
      canvas.height = H;
      drawLabel(canvas.getContext('2d'), record, W, H, accentRGB);
    });
  }, [records.map(r => r.id).join(','), accentRGB]);

  const downloadAll = () => {
    records.forEach((record, i) => {
      const canvas = canvasRefs.current[i];
      if (!canvas) return;
      setTimeout(() => {
        const a = document.createElement('a');
        a.download = `label-${(record.artist + '-' + record.title).replace(/[^a-z0-9]/gi, '-').toLowerCase()}.png`;
        a.href = canvas.toDataURL('image/png');
        a.click();
      }, i * 200);
    });
  };

  const printAll = () => {
    const win = window.open('', '_blank');
    const imgs = records.map((record, i) => {
      const canvas = canvasRefs.current[i];
      return canvas ? `<div style="page-break-inside:avoid;margin-bottom:16px"><img src="${canvas.toDataURL('image/png')}" style="width:100%;max-width:700px;display:block" /><div style="font-family:monospace;font-size:11px;color:#666;margin-top:4px">${record.artist} - ${record.title}</div></div>` : '';
    }).join('');
    win.document.write(`<html><head><title>${APP_NAME} Labels</title><style>body{margin:24px;background:#fff}@media print{body{margin:0}}</style></head><body>${imgs}<script>window.onload=()=>{window.print();window.close()}<\/script></body></html>`);
    win.document.close();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.92)', backdropFilter: 'blur(16px)' }}
      onClick={onClose}>
      <div className="relative w-full max-w-3xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col"
        style={{ background: 'rgba(var(--bg),0.99)', border: '1px solid rgba(var(--fg),0.08)', boxShadow: '0 40px 100px -20px rgba(0,0,0,0.95)' }}
        onClick={e => e.stopPropagation()}>

        <div className="flex items-center justify-between px-6 pt-6 pb-4 shrink-0">
          <div>
            <div className="text-[13px] tracking-[0.3em] uppercase font-mono text-white/35">{t('labels.batch')}</div>
            <div className="text-white/60 text-sm font-mono mt-0.5">{t('explore.n', { count: records.length })}</div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={downloadAll}
              className="flex items-center gap-2 px-4 py-2 rounded-full text-[14px] font-mono transition-all"
              style={{ background: `rgba(${accentRGB},0.15)`, border: `1px solid rgba(${accentRGB},0.3)`, color: `rgb(${accentRGB})` }}>
              <DownloadSimple size={13} />{t('labels.downloadAll')}
            </button>
            <button onClick={printAll}
              className="flex items-center gap-2 px-4 py-2 rounded-full text-[14px] font-mono transition-all"
              style={{ border: '1px solid rgba(var(--fg),0.12)', color: 'rgba(var(--fg),0.5)', background: 'transparent' }}>
              <Printer size={13} />{t('labels.print')}
            </button>
            <button onClick={onClose} className="w-8 h-8 rounded-full flex items-center justify-center transition-all"
              style={{ background: 'rgba(var(--fg),0.05)', border: '1px solid rgba(var(--fg),0.10)' }}>
              <X size={14} className="text-white/50" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto px-6 pb-6 flex flex-col gap-4">
          {records.map((record, i) => (
            <div key={record.id}>
              <div className="text-[13px] font-mono text-white/30 mb-1.5">{record.artist} - {record.title}</div>
              <div className="w-full rounded-xl overflow-hidden" style={{ border: '1px solid rgba(var(--fg),0.07)', aspectRatio: '1000 / 640' }}>
                <canvas ref={el => canvasRefs.current[i] = el} style={{ width: '100%', height: '100%', display: 'block' }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// eslint-disable-next-line no-unused-vars -- built, not yet routed to.
function LabelModal({ record, accentRGB, onClose }) {
  const canvasRef = useRef(null);
  const [gelatoStatus, setGelatoStatus] = useState(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = 1000, H = 640;
    canvas.width = W;
    canvas.height = H;
    drawLabel(canvas.getContext('2d'), record, W, H, accentRGB);
  }, [record.id, accentRGB]);

  const download = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.download = `label-${(record.artist + '-' + record.title).replace(/[^a-z0-9]/gi, '-').toLowerCase()}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  };

  const orderGelato = async () => {
    setGelatoStatus('ordering');
    try {
      const canvas = canvasRef.current;
      const imageData = canvas.toDataURL('image/png').split(',')[1];
      const res = await fetch('/api/gelato-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageData, record: { artist: record.artist, title: record.title } }),
      });
      const data = await res.json();
      setGelatoStatus(data.error === 'not_configured' ? 'unavailable' : 'success');
    } catch {
      setGelatoStatus('unavailable');
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.88)', backdropFilter: 'blur(14px)' }}
      onClick={onClose}>
      <div className="relative w-full max-w-2xl rounded-3xl overflow-hidden"
        style={{ background: 'rgba(var(--bg),0.99)', border: '1px solid rgba(var(--fg),0.08)', boxShadow: '0 40px 100px -20px rgba(0,0,0,0.95)' }}
        onClick={e => e.stopPropagation()}>

        <button onClick={onClose} className="absolute top-4 right-4 z-10 w-8 h-8 rounded-full flex items-center justify-center transition-all"
          style={{ background: 'rgba(var(--fg),0.05)', border: '1px solid rgba(var(--fg),0.10)' }}>
          <X size={14} className="text-white/50" />
        </button>

        <div className="p-6 md:p-8">
          <div className="text-[13px] tracking-[0.3em] uppercase font-mono text-white/35 mb-4">{t('labels.sleeve')}</div>

          <div className="w-full rounded-xl overflow-hidden mb-3" style={{ border: '1px solid rgba(var(--fg),0.07)', aspectRatio: '1000 / 640' }}>
            <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
          </div>

          <div className="text-[13px] font-mono text-white/22 mb-5">
            1000 x 640 px (approx 85 x 54 mm at 300 dpi) · sleeve label format
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button onClick={download}
              className="flex items-center gap-2 px-4 py-2.5 rounded-full text-[15px] font-mono transition-all"
              style={{ background: `rgba(${accentRGB},0.15)`, border: `1px solid rgba(${accentRGB},0.30)`, color: `rgb(${accentRGB})` }}>
              <DownloadSimple size={14} />{t('labels.png')}
            </button>

            {gelatoStatus === null && (
              <button onClick={orderGelato}
                className="flex items-center gap-2 px-4 py-2.5 rounded-full text-[15px] font-mono transition-all"
                style={{ border: '1px solid rgba(var(--fg),0.12)', color: 'rgba(var(--fg),0.45)', background: 'transparent' }}>
                <Printer size={14} />{t('labels.gelato')}
              </button>
            )}
            {gelatoStatus === 'ordering' && (
              <div className="flex items-center gap-2 text-[14px] font-mono text-white/35">
                <div className="w-3 h-3 rounded-full border animate-spin" style={{ borderColor: 'rgba(var(--fg),0.2)', borderTopColor: 'rgba(var(--fg),0.6)' }} />
                {t('labels.placing')}
              </div>
            )}
            {gelatoStatus === 'success' && (
              <div className="flex items-center gap-2 text-[14px] font-mono" style={{ color: 'rgb(120,220,140)' }}>
                <Check size={13} weight="bold" />{t('labels.placed')}
              </div>
            )}
            {gelatoStatus === 'unavailable' && (
              <div className="text-[14px] font-mono text-white/28">{t('labels.soon')}</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ----- Walkthrough steps (the About carousel) ---------------------------------

// Four steps, acid and ink, matching the splash and pricing screens. Each step
// has a mascot clip in /walkthrough (see public/walkthrough/BRIEFS.md for the
// animation briefs); until a clip is dropped in, the step falls back to its
// Phosphor icon, so this ships and looks right either way.
// Bump when a clip's bytes change at the same path, to bust browser and CDN
// caches -- the same reason SPLASH_V exists.
const WALKTHROUGH_V = '2';

// title and body are getters so they are read in the current language at
// render time; this array is built at import, before the language loads.
const WALKTHROUGH_STEPS = [
  {
    icon: Camera,
    clip: `/walkthrough/step-scan.webp?v=${WALKTHROUGH_V}`,
    get title() { return t('walk.scan.title'); },
    get body() { return t('walk.scan.body'); },
  },
  {
    icon: Check,
    clip: `/walkthrough/step-confirm.webp?v=${WALKTHROUGH_V}`,
    get title() { return t('walk.confirm.title'); },
    get body() { return t('walk.confirm.body'); },
  },
  {
    icon: Stack,
    clip: `/walkthrough/step-file.webp?v=${WALKTHROUGH_V}`,
    get title() { return t('walk.file.title'); },
    get body() { return t('walk.file.body'); },
  },
  {
    icon: MusicNotes,
    clip: `/walkthrough/step-play.webp?v=${WALKTHROUGH_V}`,
    get title() { return t('walk.play.title'); },
    get body() { return t('walk.play.body'); },
  },
];

// The acid card itself, shared by the first-run overlay and the About page.
// It was inlined in the overlay, and the About page carried a second, separate
// "How it works" grid that explained the same four things with placeholder
// icons because no clip was ever wired into it. Two explanations of one
// product, one of them with the artwork and one without. This is the one with
// the artwork, and now both screens show it.
//
// Everything above the footer is identical in both places on purpose: the
// point of putting it on About is that it is the thing the user already saw.
// Only the controls underneath differ, which is what `footer` is for.
function WalkthroughCard({ index, steps = WALKTHROUGH_STEPS, onSelect, footer }) {
  const [clipFailed, setClipFailed] = useState({});
  const current = steps[index];
  const StepIcon = current.icon;
  const showClip = !clipFailed[index];
  const Rail = onSelect ? 'button' : 'div';

  // The card is a KEYLINE, not a fill, which is how every other panel in the
  // app is drawn. That means it sits on the page's own ground rather than
  // bringing its own, so unlike the old acid card it has to answer to the
  // theme. Acid on a light ground measures 1.11:1 -- not a borderline call,
  // it simply is not there -- so in light mode the accents become ink, the
  // same swap the Scan pill makes on the home screen. The DISC stays acid in both:
  // it is a fill behind black-and-white artwork, not text.
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  const accent = isLight ? '#08080c' : ACID;
  const DISC = 176;

  return (
    <div
      className="w-full max-w-sm rounded-3xl px-7 pb-6 flex flex-col items-center text-center"
      style={{
        border: `1px solid ${accent}`,
        // Opaque: the overlay floats this over the live app, and a translucent
        // card there shows the screen it is explaining through its own body.
        background: `linear-gradient(${isLight ? 'rgba(8,8,12,0.03)' : 'rgba(202,254,4,0.05)'} 0 100%), rgb(var(--bg))`,
        marginTop: DISC / 2,
        paddingTop: 0,
        animation: 'fadeUp 0.3s ease-out',
      }}
      key={index}
    >
      {/* The mascot's own ground, breaking the top edge.
          The ring is the page colour, not a border: it KNOCKS OUT the keyline
          where the disc crosses it. Without it the line runs on behind the
          disc and the join reads as two things overlapping by accident
          rather than one sitting in front of the other. boxShadow rather
          than a border so it costs no layout. */}
      <div
        className="rounded-full flex items-center justify-center shrink-0"
        style={{
          width: DISC, height: DISC, marginTop: -(DISC / 2),
          background: ACID,
          boxShadow: '0 0 0 7px rgb(var(--bg))',
        }}
      >
        {showClip ? (
          /* Sized past the disc on purpose. Every clip is a 780x440 landscape
             canvas with the character in a narrow centre column -- for the
             scan step the ink is 239x330 of it -- so fitting the IMAGE inside
             the disc fits its empty margins and leaves the character about
             54px tall in a 152px disc. Sizing to the character instead means
             the transparent margins hang outside the circle, which costs
             nothing because they are transparent. The 6px nudge stands the
             mascot on the disc's lower third rather than floating it.
             The four clips do not share a fill ratio (scan 75% of canvas
             height, confirm 92%), so the character still changes size a
             little between steps; normalising that needs the WebPs recropped
             to their ink box, which is a composite-and-re-encode because they
             are animated. */
          <img
            src={current.clip}
            alt=""
            onError={() => setClipFailed(f => ({ ...f, [index]: true }))}
            style={{ width: 268, height: 151, marginTop: 6, objectFit: 'contain', maxWidth: 'none' }}
          />
        ) : (
          <StepIcon size={54} weight="light" style={{ color: '#08080c' }} />
        )}
      </div>

      <div className="font-mono mt-5 mb-2" style={{ fontSize: 10, letterSpacing: '0.26em', color: accent }}>
        {String(index + 1).padStart(2, '0')} / {String(steps.length).padStart(2, '0')}
      </div>

      <h2 className="text-2xl font-display mb-2.5">{current.title}</h2>

      <p className="text-sm leading-relaxed mb-6" style={{ color: 'rgba(var(--fg),0.62)' }}>{current.body}</p>

      {/* Progress rail. On the overlay it reports progress through a sequence,
          so it fills up to the current step. On About nothing is in sequence
          and every step is reachable, so it becomes a row of real buttons and
          marks only the one you are on. A filled-to-here rail would otherwise
          imply a progress you are not making. */}
      <div className="flex w-full gap-1.5 mb-6">
        {steps.map((stepDef, i) => (
          <Rail
            key={i}
            {...(onSelect ? {
              type: 'button',
              onClick: () => onSelect(i),
              'aria-label': t('walk.stepAria', { n: i + 1, title: stepDef.title }),
              'aria-current': i === index ? 'true' : undefined,
            } : {})}
            className={`flex-1 rounded-full transition-all${onSelect ? ' cursor-pointer' : ''}`}
            style={{
              height: onSelect ? 4 : 3,
              padding: 0,
              border: 'none',
              background: (onSelect ? i === index : i <= index) ? accent : 'rgba(var(--fg),0.16)',
            }} />
        ))}
      </div>

      {footer}
    </div>
  );
}

// The card's own button styles, so the two callers cannot drift apart. Both
// footers used to be written for an acid card -- ink text on a faint ink
// wash -- which on this one is black on black.
export function walkthroughBtn(kind) {
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  const accent = isLight ? '#08080c' : ACID;
  const onAccent = isLight ? '#ffffff' : '#08080c';
  // Acid marks the PRIMARY action and nothing else, the same rule the home
  // screen's tiles follow: one filled thing on the card, and it is the one
  // that moves you forward.
  if (kind === 'primary') {
    return { background: accent, color: onAccent, border: 'none', fontWeight: 700, letterSpacing: '0.02em', cursor: 'pointer' };
  }
  return { background: 'transparent', color: 'rgba(var(--fg),0.72)', border: '1px solid rgba(var(--fg),0.18)', fontWeight: 600, letterSpacing: '0.02em', cursor: 'pointer' };
}

// eslint-disable-next-line no-unused-vars -- built, not yet routed to.
function RoadmapFooter({ accentRGB }) {
  const items = [
    { label: "Phase 1", title: "Scan and Identify", desc: "Vision · Discogs · Spotify · Done", done: true },
    { label: "Phase 2", title: "Collection", desc: "Save · crates · carousel · export · Done", done: true },
    { label: "Phase 3", title: "Record Boxes", desc: "Virtual crates · drag · multi-box assignment" },
    { label: "Phase 4", title: "DJ Mode", desc: "BPM filter · set builder" },
    { label: "Phase 5", title: "Archetype Engine", desc: "Clustering · pinnable lenses" },
  ];
  return (
    <footer className="relative z-10 px-5 md:px-10 pb-16 max-w-7xl mx-auto mt-24 md:mt-36">
      <div className="text-[13px] tracking-[0.3em] uppercase text-white/20 mb-5 font-mono">Roadmap</div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
        {items.map((item, i) => (
          <div key={i} className="p-4 rounded-2xl" style={{ background: item.done ? "rgba(var(--fg),0.035)" : "transparent", border: item.done ? "1px solid rgba(var(--fg),0.09)" : "1px solid rgba(var(--fg),0.04)", opacity: item.done ? 1 : 0.45 }}>
            <div className="text-[11px] tracking-[0.25em] uppercase mb-2 font-mono" style={{ color: item.done ? `rgba(${accentRGB},0.6)` : "rgba(var(--fg),0.25)" }}>{item.label}</div>
            <div className="text-sm md:text-base leading-tight mb-1 font-display text-white/80">{item.title}</div>
            <div className="text-[14px] text-white/30 leading-snug">{item.desc}</div>
          </div>
        ))}
      </div>
    </footer>
  );
}

'use client';
/* GymOps marketing site, teal V1.
   Ported 1:1 from the static design-system prototype into Next.js:
   same markup/behaviour, but compiled ahead of time with production React
   (no in-browser Babel, no DOM-mutating lucide.createIcons), so it is fast
   and stable on mobile. Components share one module scope, so the original
   cross-references (<Phone>, <FeatureRow>, GO, ...) resolve unchanged. */
import React from 'react';
import { icons } from 'lucide-react';
import { GO, GOP } from '@/lib/site-data';
import { STARTEN } from '@/lib/start-content';
import { BOOKING_SYSTEMS } from '@/lib/booking-systems';
import { CIJFER_VELDEN, VOORBEELD, VOORBEELD_WEEK, VOORBEELDEN, MAX_UREN_PER_WEEK, URENLADDER, tredeVan, LEGE_INVOER, NODIG, kies, naarMaand, leesGetal, invoerGetal, bedrag, invoerBedrag, uurloon, omzetPerLes, jouVervangen, jouVervangenLoondienst, waardeVanDeGym, WAARDE } from '@/lib/webinar-cijfers';
import BookingCalendar from './BookingCalendar';
import PodcastFragment from '@/components/PodcastFragment';
import ProductVoorbeeld from '@/components/ProductVoorbeeld';
import PricingOverview, { PricingStart } from '@/components/PricingOverview';
import RoutekaartTeaser from '@/components/RoutekaartTeaser';

const { useState, useEffect, useRef, useMemo, useCallback, useLayoutEffect } = React;

/* Icon: React-safe replacement for the prototype's <Icon data-lucide="x"> + lucide.createIcons().
   Renders the real lucide-react SVG component so React owns the node. */
const toPascal = (s) => String(s || '').split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('');
function Icon({ 'data-lucide': dl, name, ...rest }) {
  const Cmp = icons[toPascal(dl || name)];
  return Cmp ? <Cmp {...rest} /> : null;
}

/* Scroll-reveal: adds .in when an element is in view OR has been scrolled past.
   Re-queries the DOM each pass and never drops the listener, so a fast mobile
   fling can't skip a block (the bug that left whole sections invisible).
   Respects reduced motion. */
function useReveal() {
  useEffect(() => {
    const sel = '[data-reveal],[data-reveal-stagger],.split-line';
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { document.querySelectorAll(sel).forEach((e) => e.classList.add('in')); return; }
    let raf = 0;
    const check = () => {
      const h = window.innerHeight;
      document.querySelectorAll(sel + ':not(.in)').forEach((e) => {
        // reveal as soon as the top crosses 92% of the viewport, and keep it
        // revealed once scrolled past (no bottom>0 gate that skips fast flings)
        if (e.getBoundingClientRect().top < h * 0.92) e.classList.add('in');
      });
    };
    const onScroll = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(check); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    check();
    const timers = [60, 200, 500, 1200].map((ms) => setTimeout(check, ms));
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
    };
  }, []);
}

function useLucide() { /* icons now render via <Icon>; nothing to do */ }

/* A section link must land after the mobile layout and fonts have settled. */
function useStartAnchor() {
  useEffect(() => {
    if (window.location.hash !== '#starten') return;
    let cancelled = false;
    let frame = 0;
    const cancel = () => { cancelled = true; cancelAnimationFrame(frame); };
    const events = ['wheel', 'touchstart', 'keydown'];
    events.forEach((event) => window.addEventListener(event, cancel, { once: true, passive: true }));
    document.fonts.ready.then(() => {
      if (cancelled) return;
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          if (!cancelled && window.location.hash === '#starten') {
            document.getElementById('starten')?.scrollIntoView({ behavior: 'instant', block: 'start' });
          }
        });
      });
    });
    return () => {
      cancel();
      events.forEach((event) => window.removeEventListener(event, cancel));
    };
  }, []);
}

function SplitHeadline({ lines, className = '', style = {} }) {
  return (
    <h1 className={className} style={style}>
      {lines.map((line, li) => (
        <span className="split-line" key={li} style={{ display: 'block', transitionDelay: (li * 0.08) + 's' }}>
          {line.split(' ').map((w, wi) => (
            <span className="split-word" key={wi} style={{ transitionDelay: (li * 0.18 + wi * 0.06) + 's', marginRight: '0.28em' }}>{w}</span>
          ))}
        </span>
      ))}
    </h1>
  );
}

/* Viewport hook. SSR-safe: starts false, corrects on mount. */
function useIsMobile(bp) {
  bp = bp || 820;
  const [m, setM] = useState(false);
  useEffect(() => {
    const on = () => setM(window.innerWidth <= bp);
    window.addEventListener('resize', on, { passive: true });
    on();
    return () => window.removeEventListener('resize', on);
  }, [bp]);
  return m;
}

/* Internal link normaliser: prototype .html names -> clean Next routes. */
const route = (h) => !h ? h : h === 'index.html' ? '/' : (h.charAt(0) === '#' || h.indexOf('http') === 0) ? h : '/' + h.replace('-v1', '').replace('.html', '');

/* Externe booking-link: na het invullen van het lead-formulier sturen we de
   bezoeker hierheen om direct een tijd te kiezen. */
const BOOKING_URL = 'https://links.gymops.nl/widget/booking/9peD9aOwQ1sN9F4gOhev';

/* GoHighLevel inbound webhook: het lead-formulier duwt de gegevens hierheen. */
const GHL_WEBHOOK_URL = 'https://services.leadconnectorhq.com/hooks/5o3lAbdsLNLtkKEcTJYU/webhook-trigger/f7dc4dc8-1440-4c19-a9a4-e2faddd1c902';

/* Alle CTA-knoppen openen het lead-formulier i.p.v. direct door te linken.
   We gebruiken een window-event zodat elke knop de centrale modal kan openen
   zonder dat we door alle componenten heen state hoeven te rijgen. */
const LEAD_EVENT = 'gymops:open-lead-form';
const openLeadForm = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(LEAD_EVENT)); };
const openLeadFormClick = (e) => { e.preventDefault(); openLeadForm(); };

/* SceneBoundary — vangt een eventuele render-fout in een graphic op, zodat
   nooit de hele pagina crasht (toont dan simpelweg niets i.p.v. de site-crash). */
class SceneBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { /* stil opvangen */ }
  render() { return this.state.failed ? (this.props.fallback || null) : this.props.children; }
}

/* LockScene — pint de sectie vast en laat je er HORIZONTAAL doorheen vegen
   i.p.v. verticaal te scrollen. Zodra de sectie het scherm vult wordt de
   verticale scroll geblokkeerd; een horizontale veeg (touch) of zijwaartse
   trackpad/wheel laat dezelfde bewegende graphic stap voor stap doorlopen.
   Pas na de laatste stap laat de lock los en scrollt de pagina verder.
   De graphic blijft één doorlopende instantie (children(step)) zodat hij
   meeanimeert net als voorheen. Reduced motion / no-JS: toont de laatste stap
   statisch en lockt nooit. */
function LockScene({ steps, children }) {
  useLucide();
  const sectionRef = useRef(null);
  const [step, setStep] = useState(0);
  const [pinned, setPinned] = useState(false);
  const R = useRef({ step: 0, locked: false, acc: 0, lastY: 0, lastStepT: 0, cooldownUntil: 0 });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || steps <= 1) { R.current.step = steps - 1; setStep(steps - 1); return; }
    const el = sectionRef.current; if (!el) return;
    const docEl = document.documentElement;

    let dead = false;                              // veiligheidsklep: bij een fout schakelen we de lock uit
    const clearLock = () => {
      try { docEl.style.overflow = ''; document.body.style.overflow = ''; } catch (_) {}
      R.current.locked = false;
      setPinned(false);
    };

    const setStepSafe = (s) => {
      s = Math.max(0, Math.min(steps - 1, s));
      R.current.step = s;
      setStep((prev) => (prev === s ? prev : s));
    };
    const now = () => (window.performance ? performance.now() : Date.now());

    const lock = (fromBelow) => {
      if (R.current.locked) return;
      const r = el.getBoundingClientRect();
      const absTop = window.scrollY + r.top;
      window.scrollTo(0, absTop);                 // snap de sectie strak in beeld
      R.current.locked = true;
      R.current.acc = 0;
      docEl.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
      setPinned(true);
      setStepSafe(fromBelow ? steps - 1 : 0);
    };

    const release = (dir) => {
      if (!R.current.locked) return;
      clearLock();
      const r = el.getBoundingClientRect();
      const absTop = window.scrollY + r.top;
      const vh = window.innerHeight;
      let target;
      if (dir > 0) {
        // lijn de volgende sectie strak bovenaan uit i.p.v. tot de bodem van de graphic te zakken
        const feat = el.closest('.pinned-feature');
        const next = feat && feat.nextElementSibling;
        target = next ? window.scrollY + next.getBoundingClientRect().top : absTop + r.height + 2;
      } else {
        target = absTop - vh - 2;
      }
      window.scrollTo(0, Math.max(0, target));
      R.current.cooldownUntil = now() + 650;
    };

    // elke handler wordt afgeschermd: gaat er iets mis, dan unlocken we en
    // schakelen de lock voorgoed uit zodat de pagina nooit crasht of vastloopt.
    const guard = (fn) => (e) => {
      if (dead) return;
      try { fn(e); } catch (_) { dead = true; clearLock(); }
    };

    // vastklikken zodra de sectie het scherm (bijna) vult
    const onScroll = guard(() => {
      if (R.current.locked || now() < R.current.cooldownUntil) { R.current.lastY = window.scrollY; return; }
      const y = window.scrollY;
      const down = y >= R.current.lastY;
      R.current.lastY = y;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      if (r.top <= vh * 0.28 && r.bottom >= vh * 0.72) lock(!down);
    });

    const STEP_PX = 80;
    const advance = (dir) => {
      const t = now();
      if (t - R.current.lastStepT < 110) return;   // niet door de stappen heen flitsen
      R.current.lastStepT = t;
      const cur = R.current.step;
      if (dir > 0) { if (cur >= steps - 1) release(1); else setStepSafe(cur + 1); }
      else { if (cur <= 0) release(-1); else setStepSafe(cur - 1); }
    };

    const onWheel = guard((e) => {
      if (!R.current.locked) return;
      e.preventDefault();
      const d = Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      R.current.acc += d;
      let safety = 0;
      while (R.current.acc >= STEP_PX && safety++ < 20) { R.current.acc -= STEP_PX; advance(1); if (!R.current.locked) { R.current.acc = 0; break; } }
      while (R.current.acc <= -STEP_PX && safety++ < 40) { R.current.acc += STEP_PX; advance(-1); if (!R.current.locked) { R.current.acc = 0; break; } }
    });

    let tx = 0;
    const onTouchStart = guard((e) => { if (e.touches && e.touches[0]) tx = e.touches[0].clientX; });
    const onTouchMove = guard((e) => {
      if (!R.current.locked) return;
      if (!e.touches || !e.touches[0]) return;
      e.preventDefault();
      const dx = e.touches[0].clientX - tx;
      const SW = 46;
      if (dx <= -SW) { tx = e.touches[0].clientX; advance(1); }   // naar links vegen = volgende
      else if (dx >= SW) { tx = e.touches[0].clientX; advance(-1); }
    });

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    R.current.lastY = window.scrollY;
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      clearLock();
    };
  }, [steps]);

  return (
    <div ref={sectionRef} className={'lockscene' + (pinned ? ' is-pinned' : '')}>
      <div className="lockscene-inner">
        <SceneBoundary>{children(step)}</SceneBoundary>
        {steps > 1 && (
          <React.Fragment>
            <div className="scrollscene-dots" aria-hidden="true">
              {Array.from({ length: steps }).map((_, i) => (
                <span key={i} className={'ssd' + (i <= step ? ' on' : '')} />
              ))}
            </div>
            <div className={'lockscene-hint' + (pinned && step < steps - 1 ? ' show' : '')} aria-hidden="true">
              <Icon data-lucide="chevrons-right" style={{ width: 16, height: 16 }}></Icon> veeg
            </div>
          </React.Fragment>
        )}
      </div>
    </div>
  );
}

/* PinnedFeature — home feature block: text on top, graphic below in a pinned
   scroll-scene the visitor scrolls through step by step. */
/* StepBadge — grote genummerde badge (1/2/3) boven de eyebrow van de drie
   home-uitlegblokken, zodat ze aansluiten op "hieronder leggen we elk van de
   drie uit". align bepaalt of de badge gecentreerd of links uitlijnt. */
function StepBadge({ num, align = 'center' }) {
  return (
    <div style={{ display: 'flex', justifyContent: align === 'center' ? 'center' : 'flex-start', marginBottom: 18 }}>
      <div style={{ width: 56, height: 56, borderRadius: 999, background: 'var(--ink)', color: 'var(--mint-light)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, fontWeight: 800, letterSpacing: '-.02em',
        boxShadow: '0 12px 28px -12px rgba(10,10,15,.45)' }}>{num}</div>
    </div>
  );
}

function PinnedFeature({ eyebrow, title, items, link, steps, renderGraphic, soft, staticStep, num }) {
  useReveal();
  const m = useIsMobile();
  const lnk = (h) => route(h);
  return (
    <section className={'section pinned-feature' + (soft ? ' section-soft' : '')} style={{ padding: m ? '52px 0 0' : '88px 0 0' }}>
      <div className="wrap">
        <div data-reveal style={{ maxWidth: 720, margin: '0 auto', textAlign: 'center' }}>
          {num != null && <StepBadge num={num} />}
          <div className="eyebrow" style={{ marginBottom: 16 }}>{eyebrow}</div>
          <h2 style={{ fontSize: 'clamp(26px,3.2vw,40px)', fontWeight: 800, letterSpacing: '-.025em', color: 'var(--ink)' }}>{title}</h2>
        </div>
        <div data-reveal style={{ maxWidth: 1040, margin: '0 auto', textAlign: 'center' }}>
          <div style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : 'repeat(' + items.length + ', 1fr)', gap: m ? 18 : 30, marginTop: 28 }}>
            {items.map((it, i) => (
              <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', textAlign: 'left' }}>
                <div className="icon-chip" style={{ width: 40, height: 40, borderRadius: 12, flexShrink: 0 }}><Icon data-lucide={it.icon} style={{ width: 19, height: 19, color: 'var(--mint-deep)' }}></Icon></div>
                <div>
                  <h4 style={{ fontSize: 16, fontWeight: 700, color: 'var(--fg1)' }}>{it.title}</h4>
                  <p style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--fg3)', marginTop: 4 }}>{it.body}</p>
                </div>
              </div>
            ))}
          </div>
          {link && <a href={lnk(link.href)} className="btn-soft" style={{ marginTop: 26 }}>{link.label}<Icon data-lucide="arrow-right"></Icon></a>}
        </div>
      </div>
      {staticStep != null ? (
        <div className="wrap" style={{ overflow: 'hidden', paddingTop: m ? 40 : 64 }}>
          <div style={{ width: '100%', maxWidth: 560, margin: '0 auto' }}>
            {renderGraphic(staticStep)}
          </div>
        </div>
      ) : (
        <LockScene steps={steps}>
          {(step) => (
            <div className="wrap" style={{ overflow: 'hidden' }}>
              <div style={{ width: '100%', maxWidth: 560, margin: '0 auto' }}>
                {renderGraphic(step)}
              </div>
            </div>
          )}
        </LockScene>
      )}
    </section>
  );
}


/* ============================ PhoneScreens.jsx ============================ */
/* Phone frame + low-fi screen mockups for the PinnedPhoneStory.
   iPhone-style black frame, no hand/thumb (B2B tone). Exposes to window. */

function Phone({ children, w = 236, style = {}, className = '' }) {
  const h = Math.round(w * 2.04);
  const BASE = 220;                 // design width of the inner screen
  const innerW = w - 16, innerH = h - 16;
  const scale = innerW / BASE;      // scale all content to the frame width
  const baseH = innerH / scale;     // base canvas height so it fills after scaling
  return (
    <div className={className} style={{ width: w, height: h, background: '#0A0A0F', borderRadius: Math.round(w * 0.165), padding: 8,
      boxShadow: '0 30px 70px -24px rgba(10,10,15,.5), 0 0 0 1px rgba(255,255,255,.04)', ...style }}>
      <div style={{ position: 'relative', width: '100%', height: '100%', background: '#fff', borderRadius: Math.round(w * 0.12), overflow: 'hidden' }}>
        {/* fixed-design canvas, scaled to the frame so content never clips */}
        <div style={{ position: 'absolute', top: 0, left: 0, width: BASE, height: baseH, transformOrigin: 'top left', transform: `scale(${scale})` }}>
          <div style={{ position: 'absolute', top: 8, left: '50%', transform: 'translateX(-50%)', width: 58, height: 15, background: '#0A0A0F', borderRadius: 999, zIndex: 8 }}></div>
          {children}
        </div>
      </div>
    </div>
  );
}

/* tiny status bar */
function StatusBar({ dark }) {
  const c = dark ? '#fff' : '#0A0A0F';
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 16px 5px', fontSize: 10, fontWeight: 700, color: c }}>
      <span>9:41</span>
      <span style={{ display: 'flex', gap: 4, alignItems: 'center', opacity: .9 }}>
        <Icon data-lucide="signal" style={{ width: 12, height: 12 }}></Icon>
        <Icon data-lucide="battery-full" style={{ width: 14, height: 14 }}></Icon>
      </span>
    </div>
  );
}

/* SCENE 2 — incoming lead, WhatsApp-style + coach-task notification */
function LeadScreen() {
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#ECEFF1', display: 'flex', flexDirection: 'column' }}>
      <div style={{ background: '#0b8f63', paddingTop: 4 }}>
        <StatusBar dark />
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '6px 14px 12px' }}>
          <Icon data-lucide="chevron-left" style={{ width: 18, height: 18, color: '#fff' }}></Icon>
          <div style={{ width: 30, height: 30, borderRadius: 999, background: 'rgba(255,255,255,.22)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon data-lucide="dumbbell" style={{ width: 15, height: 15, color: '#fff' }}></Icon>
          </div>
          <div><div style={{ color: '#fff', fontWeight: 700, fontSize: 12.5, whiteSpace: 'nowrap' }}>CrossFit Zuidlaren</div><div style={{ color: 'rgba(255,255,255,.7)', fontSize: 9.5 }}>via WhatsApp</div></div>
        </div>
      </div>

      <div style={{ flex: 1, padding: '12px 13px', display: 'flex', flexDirection: 'column', gap: 9 }}>
        {/* coach-task notification banner */}
        <div className="lead-banner" style={{ background: 'var(--ink)', borderRadius: 12, padding: '10px 12px', display: 'flex', alignItems: 'flex-start', gap: 9, boxShadow: '0 8px 20px -10px rgba(10,10,15,.4)' }}>
          <div style={{ width: 24, height: 24, borderRadius: 7, background: 'rgba(52,211,153,.16)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Icon data-lucide="bell" style={{ width: 13, height: 13, color: 'var(--mint-light)' }}></Icon>
          </div>
          <div><div style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--mint-light)', marginBottom: 2 }}>NIEUWE TAAK VOOR COACH SANNE</div><div style={{ fontSize: 11, color: '#fff', lineHeight: 1.35 }}>Bel Mark Janssen binnen 24u</div></div>
        </div>

        <div style={{ alignSelf: 'flex-end', maxWidth: '88%', background: '#D9FDD3', borderRadius: '14px 14px 4px 14px', padding: '10px 12px', marginTop: 4 }}>
          <p style={{ fontSize: 11.5, lineHeight: 1.45, color: '#0A0A0F' }}>Hi Mark! Bedankt voor je interesse in CrossFit Zuidlaren. Wanneer kom je langs voor een kennismaking?</p>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 3, marginTop: 4, fontSize: 9, color: '#557' }}>09:14 <Icon data-lucide="check-check" style={{ width: 12, height: 12, color: 'var(--mint-deep)' }}></Icon></div>
        </div>
        <div style={{ alignSelf: 'center', fontSize: 9, color: '#7A8691', background: 'rgba(255,255,255,.75)', padding: '4px 10px', borderRadius: 999, fontWeight: 600 }}>47 seconden na aanvraag</div>
      </div>
    </div>
  );
}

/* SCENE 2 — member milestone + handwritten card preview */
function MilestoneScreen() {
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#fff', display: 'flex', flexDirection: 'column' }}>
      <StatusBar />
      <div style={{ padding: '6px 16px 4px', display: 'flex', alignItems: 'center', gap: 7 }}>
        <Icon data-lucide="chevron-left" style={{ width: 17, height: 17, color: 'var(--fg3)' }}></Icon>
        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink)' }}>Ledenprofiel</span>
      </div>

      <div style={{ padding: '10px 16px', display: 'flex', alignItems: 'center', gap: 11 }}>
        <div style={{ width: 42, height: 42, borderRadius: 999, background: 'var(--ink)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 16 }}>L</div>
        <div><div style={{ fontSize: 15, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-.01em' }}>Lisa de Vries</div><div style={{ fontSize: 10.5, color: 'var(--fg3)' }}>Lid sinds maart 2024 · 99 lessen</div></div>
      </div>

      <div style={{ margin: '6px 14px', background: 'var(--mint-tint)', border: '1px solid rgba(16,185,129,.25)', borderRadius: 13, padding: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 8 }}>
          <Icon data-lucide="trophy" style={{ width: 15, height: 15, color: 'var(--mint-deep)' }}></Icon>
          <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--mint-deep)' }}>100ste les morgen</span>
        </div>
        <p style={{ fontSize: 11, color: 'var(--fg2)', lineHeight: 1.4, marginBottom: 10 }}>Verstuur een handgeschreven kaart om de mijlpaal te vieren?</p>
        <div style={{ background: 'var(--mint)', color: '#fff', fontSize: 11, fontWeight: 700, padding: '8px 0', borderRadius: 9, textAlign: 'center' }}>Verstuur handgeschreven kaart</div>
      </div>

      <div style={{ margin: '8px 18px', background: '#FBFAF7', border: '1px solid #ECE7DD', borderRadius: 12, padding: 13, transform: 'rotate(-1.4deg)', boxShadow: '0 8px 18px -10px rgba(10,10,15,.25)' }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', marginBottom: 5 }}>Lieve Lisa,</div>
        <p style={{ fontSize: 11, color: 'var(--fg2)', lineHeight: 1.5 }}>Gefeliciteerd met je 100ste les! Geniet ervan, en tot dinsdag in de gym.</p>
        <p style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--fg3)', marginTop: 7 }}>- Sanne en team Zuidlaren</p>
      </div>
    </div>
  );
}

/* Mobile dashboard — metric cards (this month) + funnel.
   Modelled on the real GymOps mobile dashboard, rebranded to CrossFit Zuidlaren. */
function DashboardScreen() {
  const p = GO.product;
  return (
    <div style={{ position: 'absolute', inset: 0, background: 'var(--bg-soft)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <StatusBar />
      <div style={{ padding: '4px 14px 11px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-.02em' }}>Dashboard</span>
            <Icon data-lucide="chevron-down" style={{ width: 13, height: 13, color: 'var(--fg3)' }}></Icon>
          </div>
          <div style={{ fontSize: 9.5, color: 'var(--fg3)' }}>Deze maand</div>
        </div>
        <div style={{ display: 'flex', gap: 9 }}>
          <Icon data-lucide="refresh-cw" style={{ width: 15, height: 15, color: 'var(--fg2)' }}></Icon>
          <Icon data-lucide="calendar" style={{ width: 15, height: 15, color: 'var(--fg2)' }}></Icon>
        </div>
      </div>

      <div style={{ padding: '0 12px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {p.metrics.map(mt => (
          <div key={mt.label} style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 12, padding: '10px 11px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 }}>
              <span style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--ink)', lineHeight: 1.25, paddingRight: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{mt.label}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                <Icon data-lucide="sparkles" style={{ width: 11, height: 11, color: 'var(--mint)' }}></Icon>
                <Icon data-lucide="maximize-2" style={{ width: 9, height: 9, color: 'var(--fg3)' }}></Icon>
              </div>
            </div>
            <div style={{ height: 1, background: 'var(--border)', margin: '0 0 9px' }}></div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
              <span style={{ fontSize: 21, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-.03em', lineHeight: 1 }}>{mt.value}</span>
              <span style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--mint-deep)', display: 'flex', alignItems: 'center', gap: 1 }}>
                <Icon data-lucide="triangle" style={{ width: 8, height: 8, fill: 'var(--mint-deep)' }}></Icon>{mt.delta}
              </span>
            </div>
            <div style={{ fontSize: 7.5, color: 'var(--fg3)', marginTop: 6 }}>{p.mobileRange}</div>
          </div>
        ))}
      </div>

      <div style={{ margin: '9px 12px 0', background: '#fff', border: '1px solid var(--border)', borderRadius: 12, padding: '10px 11px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 }}>
          <span style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--ink)' }}>Funnel</span>
          <span style={{ fontSize: 8, fontWeight: 700, color: 'var(--mint-deep)', background: 'var(--mint-tint)', borderRadius: 5, padding: '2px 6px' }}>Free intro pijplijn</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {p.funnel.slice(0, 4).map(f => (
            <div key={f.label} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <span style={{ fontSize: 8, color: 'var(--fg2)', width: 74, flexShrink: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.label}</span>
              <div style={{ flex: 1, height: 11, background: 'var(--bg-soft)', borderRadius: 4, overflow: 'hidden' }}>
                <div style={{ width: f.pct + '%', height: '100%', borderRadius: 4, background: 'linear-gradient(90deg, var(--mint-deep), var(--mint-light))' }} />
              </div>
              <span style={{ fontSize: 8, fontWeight: 700, color: 'var(--ink)', width: 22, textAlign: 'right' }}>{f.pct}%</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* Mobile owner overview — open vs done task counts + per-coach progress.
   Shows the owner what's open, what's done and where it stalls. */
function TaskOverviewScreen() {
  const p = GO.product;
  const o = p.taskOverview;
  const tiles = [
    { label: 'Openstaand', value: o.open, icon: 'circle-dot', accent: false },
    { label: 'Afgerond', value: o.done, icon: 'circle-check-big', accent: true },
  ];
  return (
    <div style={{ position: 'absolute', inset: 0, background: 'var(--bg-soft)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <StatusBar />
      <div style={{ padding: '4px 14px 11px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-.02em' }}>Taken</span>
            <Icon data-lucide="chevron-down" style={{ width: 13, height: 13, color: 'var(--fg3)' }}></Icon>
          </div>
          <div style={{ fontSize: 9.5, color: 'var(--fg3)' }}>Deze week</div>
        </div>
        <div style={{ display: 'flex', gap: 9 }}>
          <Icon data-lucide="sliders-horizontal" style={{ width: 15, height: 15, color: 'var(--fg2)' }}></Icon>
          <Icon data-lucide="calendar" style={{ width: 15, height: 15, color: 'var(--fg2)' }}></Icon>
        </div>
      </div>

      <div style={{ padding: '0 12px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {tiles.map(t => (
          <div key={t.label} style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 12, padding: '10px 11px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 8 }}>
              <Icon data-lucide={t.icon} style={{ width: 12, height: 12, color: t.accent ? 'var(--mint-deep)' : 'var(--fg3)' }}></Icon>
              <span style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--ink)' }}>{t.label}</span>
            </div>
            <div style={{ fontSize: 24, fontWeight: 800, color: t.accent ? 'var(--mint-deep)' : 'var(--ink)', letterSpacing: '-.03em', lineHeight: 1 }}>{t.value}</div>
            <div style={{ fontSize: 7.5, color: 'var(--fg3)', marginTop: 6 }}>Deze week</div>
          </div>
        ))}
      </div>

      <div style={{ margin: '9px 12px 0', background: '#fff', border: '1px solid var(--border)', borderRadius: 12, padding: '10px 11px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 }}>
          <span style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--ink)' }}>Per coach</span>
          <span style={{ fontSize: 8, fontWeight: 700, color: 'var(--mint-deep)', background: 'var(--mint-tint)', borderRadius: 5, padding: '2px 6px' }}>Afgerond</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {o.coaches.map(c => (
            <div key={c.name}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ fontSize: 8.5, fontWeight: 600, color: 'var(--fg2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                  {c.flag && <span style={{ fontSize: 7.5, fontWeight: 700, color: '#B45309', background: 'rgba(245,158,11,.14)', borderRadius: 999, padding: '2px 6px' }}>{c.flag}</span>}
                  <span style={{ fontSize: 8, fontWeight: 700, color: 'var(--ink)' }}>{c.done}/{c.total}</span>
                </div>
              </div>
              <div style={{ height: 6, background: 'var(--bg-soft)', borderRadius: 4, overflow: 'hidden' }}>
                <div style={{ width: (c.done / c.total * 100) + '%', height: '100%', borderRadius: 4, background: c.flag ? 'linear-gradient(90deg, #F59E0B, #FBBF24)' : 'linear-gradient(90deg, var(--mint-deep), var(--mint-light))' }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* Mobile Task Manager — pending tasks with member name, assignee + status badge.
   Modelled on the real GymOps mobile task manager, rebranded to our flow. */
function StaffScreen({ animate, step, tasks: taskList }) {
  const p = GO.product;
  const tasks = taskList || p.tasks;
  const controlled = step != null;
  const chips = [['Alles', false], ['Openstaand', true], ['Afgerond', false]];
  const [n, setN] = React.useState(controlled ? 0 : (animate ? 0 : tasks.length));
  const rootRef = React.useRef(null);
  const [started, setStarted] = React.useState(false);
  React.useEffect(() => { if (controlled) setN(Math.max(0, Math.min(tasks.length, step))); }, [controlled, step, tasks.length]);
  React.useEffect(() => {
    if (!animate) return;
    const el = rootRef.current; if (!el) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { setStarted(true); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, [animate]);
  React.useEffect(() => { if (window.lucide) window.lucide.createIcons(); }, [n]);
  React.useEffect(() => {
    if (!animate || controlled) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setN(tasks.length); return; }
    if (!started) return;
    let alive = true; const timers = [];
    const wait = (ms) => new Promise(r => timers.push(setTimeout(r, ms)));
    const run = async () => {
      while (alive) {
        setN(0); await wait(650);
        for (let k = 1; k <= tasks.length && alive; k++) { setN(k); await wait(950); }
        await wait(3000);
      }
    };
    run();
    return () => { alive = false; timers.forEach(clearTimeout); };
  }, [animate, started]);
  return (
    <div ref={rootRef} style={{ position: 'absolute', inset: 0, background: '#fff', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <StatusBar />
      <div style={{ padding: '4px 14px 10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-.02em' }}>Taken</span>
        <div style={{ display: 'flex', gap: 11 }}>
          <Icon data-lucide="sliders-horizontal" style={{ width: 15, height: 15, color: 'var(--fg2)' }}></Icon>
          <Icon data-lucide="search" style={{ width: 15, height: 15, color: 'var(--fg2)' }}></Icon>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 6, padding: '0 14px 10px' }}>
        {chips.map(([t, a]) => (
          <span key={t} style={{ fontSize: 9.5, fontWeight: 700, padding: '5px 11px', borderRadius: 999,
            background: a ? 'var(--mint-tint)' : 'var(--bg-soft)', color: a ? 'var(--mint-deep)' : 'var(--fg3)',
            display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            {a && <span style={{ width: 5, height: 5, borderRadius: 999, background: 'var(--mint)' }} />}{t}
          </span>
        ))}
      </div>

      <div style={{ flex: 1, padding: '0 12px', display: 'flex', flexDirection: 'column', gap: 9, overflow: 'hidden' }}>
        {((animate || controlled) ? tasks.slice(0, n) : tasks).map((tk, i) => (
          <div key={i} style={{ background: 'var(--bg-soft-2)', border: '1px solid var(--border)', borderRadius: 12, padding: 11, animation: animate ? 'taskIn .5s cubic-bezier(.16,1,.3,1) both' : undefined }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <span style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--mint-deep)' }}>{tk.who}</span>
              <span style={{ fontSize: 8.5, color: 'var(--fg3)' }}>· {tk.when}</span>
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--ink)', lineHeight: 1.25, marginBottom: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{tk.title}</div>
            <p style={{ fontSize: 9.5, color: 'var(--fg3)', lineHeight: 1.4, marginBottom: 9, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{tk.body}</p>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 8.5, fontWeight: 600, color: 'var(--fg2)', background: '#fff', border: '1px solid var(--border)', borderRadius: 999, padding: '3px 9px', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Icon data-lucide="user" style={{ width: 9, height: 9, color: 'var(--fg3)' }}></Icon> {tk.coach || p.coach}
              </span>
              <span style={{ fontSize: 8.5, fontWeight: 700, color: tk.badge === 'Verlopen' ? '#B45309' : 'var(--mint-deep)',
                background: tk.badge === 'Verlopen' ? 'rgba(245,158,11,.14)' : 'var(--mint-tint)', borderRadius: 999, padding: '3px 9px' }}>{tk.badge}</span>
            </div>
          </div>
        ))}
      </div>

      <div style={{ position: 'absolute', right: 14, bottom: 16, width: 38, height: 38, borderRadius: 12, background: 'var(--mint)', boxShadow: 'var(--shadow-mint)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icon data-lucide="plus" style={{ width: 18, height: 18, color: '#fff' }}></Icon>
      </div>
    </div>
  );
}

/* Mobile contact card — member profile, action row, tabs + a task.
   Modelled on the real GymOps mobile contact view, rebranded to our flow. */
function ContactScreen() {
  const c = GO.product.contact;
  const actions = [['phone', 'Bel'], ['message-circle', 'Bericht'], ['mail', 'E-mail'], ['calendar', 'Afspraak'], ['circle-dollar-sign', 'Betaling']];
  const tabs = [['Details', false], ['Taken', true], ['Afspraken', false], ['Kansen', false, '2']];
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#fff', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <StatusBar />
      <div style={{ padding: '4px 14px 8px', display: 'flex', alignItems: 'center', gap: 9 }}>
        <Icon data-lucide="chevron-left" style={{ width: 18, height: 18, color: 'var(--fg2)', flexShrink: 0 }}></Icon>
        <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-.01em', flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</span>
        <Icon data-lucide="more-vertical" style={{ width: 16, height: 16, color: 'var(--fg3)', flexShrink: 0 }}></Icon>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 14px 2px' }}>
        <span style={{ fontSize: 8.5, fontWeight: 700, color: 'var(--mint-deep)', background: 'var(--mint-tint)', borderRadius: 999, padding: '4px 9px', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <Icon data-lucide="tag" style={{ width: 9, height: 9 }}></Icon>{c.tags} {c.tagMore}
        </span>
        <span style={{ fontSize: 8.5, fontWeight: 600, color: 'var(--fg2)', background: 'var(--bg-soft)', borderRadius: 999, padding: '4px 9px', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <Icon data-lucide="user" style={{ width: 9, height: 9, color: 'var(--fg3)' }}></Icon>{GO.product.owner.split(' ')[0]} B.
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '12px 0 4px' }}>
        <div style={{ width: 66, height: 66, borderRadius: 999, background: 'var(--mint-tint)', color: 'var(--mint-deep)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 23, letterSpacing: '-.02em' }}>{c.initials}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 9 }}>
          <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-.02em', whiteSpace: 'nowrap' }}>{c.name}</span>
          <Icon data-lucide="copy" style={{ width: 12, height: 12, color: 'var(--mint-deep)' }}></Icon>
          <Icon data-lucide="map-pin" style={{ width: 12, height: 12, color: 'var(--mint-deep)' }}></Icon>
        </div>
        <div style={{ fontSize: 10, color: 'var(--fg3)', marginTop: 3, whiteSpace: 'nowrap' }}>{c.phone}</div>
        <div style={{ fontSize: 10, color: 'var(--fg3)', whiteSpace: 'nowrap' }}>{c.email}</div>
        <div style={{ fontSize: 9.5, color: 'var(--fg3)', marginTop: 6 }}>Volgers: <span style={{ color: 'var(--mint-deep)', fontWeight: 700 }}>+ Volgers toewijzen</span></div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 14px 10px' }}>
        {actions.map(([ic, t]) => (
          <div key={t} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--bg-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon data-lucide={ic} style={{ width: 15, height: 15, color: 'var(--mint-deep)' }}></Icon>
            </div>
            <span style={{ fontSize: 7.5, color: 'var(--fg2)', fontWeight: 600 }}>{t}</span>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 14, padding: '0 14px', borderBottom: '1px solid var(--border)' }}>
        {tabs.map(([t, a, n]) => (
          <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '7px 0', borderBottom: '2px solid ' + (a ? 'var(--mint)' : 'transparent'), marginBottom: -1 }}>
            <span style={{ fontSize: 10, fontWeight: a ? 800 : 600, color: a ? 'var(--mint-deep)' : 'var(--fg3)' }}>{t}</span>
            {n && <span style={{ fontSize: 7.5, fontWeight: 700, color: 'var(--fg2)', background: 'var(--bg-soft)', borderRadius: 999, padding: '1px 5px' }}>{n}</span>}
          </div>
        ))}
      </div>

      <div style={{ padding: 13 }}>
        <div style={{ background: 'var(--bg-soft-2)', border: '1px solid var(--border)', borderRadius: 12, padding: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 7 }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.task.title}</span>
            <span style={{ fontSize: 8, fontWeight: 700, color: '#B45309', background: 'rgba(245,158,11,.14)', borderRadius: 999, padding: '3px 8px', flexShrink: 0 }}>Vandaag verlopen</span>
          </div>
          <p style={{ fontSize: 9.5, color: 'var(--fg3)', lineHeight: 1.45, marginBottom: 10 }}>{c.task.body}</p>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: 8 }}>
            <div><div style={{ fontSize: 8, color: 'var(--fg3)' }}>Toegewezen aan</div><div style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--mint-deep)' }}>{GO.product.owner}</div></div>
            <div style={{ textAlign: 'right' }}><div style={{ fontSize: 8, color: 'var(--fg3)' }}>Uiterste datum</div><div style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--fg2)' }}>{c.task.due}</div></div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* SCENE 1 — laptop with a gym website + pop-up lead form (HTML overlay so the
   form fields can "type" via scroll progress). `filled` pre-fills for static use.
   De site-achtergrond is de gedeelde CrossFit Zuidlaren-look. */
function WebsiteBg() {
  return <GymSiteDesktop />;
}

function PopupForm({ filled }) {
  const field = (label, cls, val, req) => (
    <div style={{ marginBottom: 6 }}>
      <div style={{ fontSize: 9, fontWeight: 600, color: 'var(--fg3)', marginBottom: 3 }}>{label}{req && ' *'}</div>
      <div style={{ border: '1px solid var(--border-strong)', borderRadius: 7, padding: '5px 9px', minHeight: 22, fontSize: 11, color: 'var(--fg1)', background: '#fff', display: 'flex', alignItems: 'center', whiteSpace: 'nowrap', overflow: 'hidden' }}>
        <span className={cls}>{filled ? val : ''}</span>
      </div>
    </div>
  );
  return (
    <div className="s1-popup" style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: '64%', maxWidth: 300, background: '#fff', borderRadius: 14, padding: 14, boxShadow: '0 30px 70px -20px rgba(0,0,0,.6)' }}>
      <div style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-.02em' }}>Plan je gratis kennismaking</div>
      <p style={{ fontSize: 9.5, lineHeight: 1.45, color: 'var(--fg3)', margin: '5px 0 9px' }}>Vrijblijvend, 20 minuten en je hoeft niet te sporten.</p>
      {field('Volledige naam', 's1-val-name', 'Mark Janssen')}
      {field('Telefoonnummer', 's1-val-phone', '06 12 34 56 78', true)}
      {field('E-mailadres', 's1-val-email', 'mark.janssen@email.nl', true)}
      <div className="s1-btn" style={{ background: 'var(--ink)', color: '#fff', fontSize: 11.5, fontWeight: 700, padding: '9px 0', borderRadius: 8, textAlign: 'center', marginTop: 5 }}>Aanvragen</div>
    </div>
  );
}

function ConfirmCard() {
  return (
    <div className="s1-confirm" style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: '62%', maxWidth: 320, background: '#fff', borderRadius: 16, padding: '26px 20px', boxShadow: '0 30px 70px -20px rgba(0,0,0,.6)', textAlign: 'center' }}>
      <div style={{ width: 46, height: 46, borderRadius: 999, background: 'var(--mint-tint)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px' }}>
        <Icon data-lucide="check" style={{ width: 24, height: 24, color: 'var(--mint-deep)' }}></Icon>
      </div>
      <div style={{ fontSize: 14.5, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-.01em' }}>Bedankt Mark,</div>
      <p style={{ fontSize: 12, color: 'var(--fg3)', marginTop: 5 }}>we nemen direct contact op.</p>
    </div>
  );
}

/* Google-zoekresultaat voor de gym , gebruikt op de website-pagina bij
   "Gevonden in Google én AI". */
function GoogleSearchMock() {
  return (
    <MockCard w={380}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 11, border: '1px solid var(--border)', borderRadius: 999, padding: '11px 16px', boxShadow: 'var(--shadow-sm)' }}>
        <Icon data-lucide="search" style={{ width: 16, height: 16, color: 'var(--fg3)' }}></Icon>
        <span style={{ fontSize: 14, color: 'var(--fg1)', fontWeight: 600 }}>crossfit zuidlaren</span>
        <Icon data-lucide="mic" style={{ width: 15, height: 15, color: 'var(--mint-deep)', marginLeft: 'auto' }}></Icon>
      </div>

      <div style={{ marginTop: 16, background: 'var(--mint-tint)', borderRadius: 14, padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 8 }}>
          <Icon data-lucide="sparkles" style={{ width: 14, height: 14, color: 'var(--mint-deep)' }}></Icon>
          <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--mint-deep)', letterSpacing: '.02em' }}>AI-overzicht</span>
        </div>
        <p style={{ fontSize: 12.5, lineHeight: 1.55, color: 'var(--fg2)' }}>CrossFit Zuidlaren is een veelzijdige gym met persoonlijke coaching voor alle niveaus. Nieuwe sporters kunnen vrijblijvend een gratis kennismaking plannen.</p>
      </div>

      <div style={{ marginTop: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 7 }}>
          <div style={{ width: 26, height: 26, borderRadius: 999, background: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Icon data-lucide="dumbbell" style={{ width: 13, height: 13, color: 'var(--mint-light)' }}></Icon>
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--fg1)', lineHeight: 1.2 }}>CrossFit Zuidlaren</div>
            <div style={{ fontSize: 11, color: '#4a7a3f' }}>crossfitzuidlaren.nl</div>
          </div>
        </div>
        <div style={{ fontSize: 16, fontWeight: 600, color: '#1a3fb8', letterSpacing: '-.01em', lineHeight: 1.3 }}>CrossFit Zuidlaren , Samen sterker in Zuidlaren</div>
        <p style={{ fontSize: 12.5, lineHeight: 1.5, color: 'var(--fg3)', marginTop: 4 }}>Word fitter en sterker met persoonlijke coaching. Plan vrijblijvend je gratis kennismaking, je hoeft niet te sporten.</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 9 }}>
          <div style={{ display: 'flex', gap: 1, color: 'var(--amber)' }}>
            {Array.from({ length: 5 }).map((_, i) => <Icon key={i} data-lucide="star" style={{ width: 12, height: 12, fill: 'currentColor' }}></Icon>)}
          </div>
          <span style={{ fontSize: 11.5, color: 'var(--fg3)' }}>· Sportschool · Open nu</span>
        </div>
      </div>
    </MockCard>
  );
}

/* CrossFit Zuidlaren website-screenshot, gebruikt als scherm op alle
   laptop-graphics. De `cta`-prop wordt genegeerd (was voor de oude HTML-versie). */
function GymSiteDesktop() {
  return <img src={GO.A + 'site-home.png'} alt="CrossFit Zuidlaren website" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', background: '#191919', display: 'block' }} />;
}

/* Desktop-homepage die in de laptop van <HomeShowcase> wordt getoond. */
function SiteHomeDesktop() {
  return <GymSiteDesktop />;
}

/* Mobiele homepage-screenshot voor de telefoon in <HomeShowcase>. */
function SiteHomeMobile() {
  return <img src={GO.A + 'site-home-mobile.png'} alt="CrossFit Zuidlaren website (mobiel)" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', background: '#191919', display: 'block' }} />;
}

/* Laptop + telefoon die dezelfde homepage tonen , voor "Op maat, in jouw merk". */
function HomeShowcase() {
  const m = useIsMobile();
  const Lw = 520;
  return (
    <div style={{ position: 'relative', width: '100%', maxWidth: Lw, paddingBottom: 30 }}>
      <div style={{ background: '#0A0A0F', borderRadius: '16px 16px 5px 5px', padding: 11, boxShadow: '0 40px 80px -30px rgba(10,10,15,.55), 0 0 0 1px rgba(255,255,255,.05)' }}>
        <div style={{ position: 'relative', width: '100%', paddingTop: '56.25%', borderRadius: 6, overflow: 'hidden', background: '#191919' }}>
          <SiteHomeDesktop />
        </div>
      </div>
      <div style={{ width: 'calc(100% + 44px)', marginLeft: -22, height: 13, background: 'linear-gradient(#d4d7dd, #a9adb6)', borderRadius: '0 0 12px 12px', position: 'relative', boxShadow: '0 14px 22px -12px rgba(10,10,15,.5)' }}>
        <div style={{ position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)', width: 100, height: 6, background: '#9498a1', borderRadius: '0 0 7px 7px' }}></div>
      </div>
      <div style={{ position: 'absolute', right: m ? -2 : -6, bottom: -10 }}>
        <Phone w={m ? 116 : 146}><SiteHomeMobile /></Phone>
      </div>
    </div>
  );
}

/* Laptop met het lead-formulier. De hele laptop (incl. formulier) wordt op een
   vaste design-breedte getekend en als geheel geschaald naar de containerbreedte,
   zodat het formulier op elk scherm netjes meeschaalt en past. */
function Laptop({ w = 580, filled = false, className = '' }) {
  const DESIGN = 580;
  const screenH = Math.round(DESIGN * 0.5625);        // 16:9, gelijk aan de andere laptops
  const LAPTOP_H = 11 + screenH + 11 + 13;            // bezel-padding + scherm + scharnier
  const ref = React.useRef(null);
  const [scale, setScale] = React.useState(1);
  React.useEffect(() => {
    const el = ref.current; if (!el) return;
    const fit = () => setScale(Math.min(1, el.clientWidth / DESIGN));
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className={className} ref={ref} style={{ width: '100%', maxWidth: w, margin: '0 auto' }}>
      <div style={{ width: DESIGN * scale, height: LAPTOP_H * scale, position: 'relative', margin: '0 auto' }}>
        <div style={{ width: DESIGN, position: 'absolute', top: 0, left: 0, transformOrigin: 'top left', transform: `scale(${scale})` }}>
          <div style={{ background: '#0A0A0F', borderRadius: '16px 16px 5px 5px', padding: 11, boxShadow: '0 40px 80px -30px rgba(10,10,15,.55), 0 0 0 1px rgba(255,255,255,.05)' }}>
            <div style={{ position: 'relative', width: '100%', height: screenH, borderRadius: 6, overflow: 'hidden', background: '#191919' }}>
              <WebsiteBg />
              <div className="s1-dim" style={{ position: 'absolute', inset: 0, background: 'rgba(10,10,15,.5)' }}></div>
              <PopupForm filled={filled} />
              {!filled && <ConfirmCard />}
            </div>
          </div>
          {/* base / hinge */}
          <div style={{ width: DESIGN + 44, marginLeft: -22, height: 13, background: 'linear-gradient(#d4d7dd, #a9adb6)', borderRadius: '0 0 12px 12px', position: 'relative', boxShadow: '0 14px 22px -12px rgba(10,10,15,.5)' }}>
            <div style={{ position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)', width: 100, height: 6, background: '#9498a1', borderRadius: '0 0 7px 7px' }}></div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* SCENE 1 (mobile) — phone die de mobiele website-screenshot toont. */
function WebPhone() {
  return <img src={GO.A + 'site-home-mobile.png'} alt="CrossFit Zuidlaren website (mobiel)" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', background: '#191919', display: 'block' }} />;
}


/* ============================ Dashboard.jsx ============================ */
/* GymOps product dashboard mockup — modelled on the real GymOps environment
   (opportunity-status donut + sales funnel), restyled to V2 brand
   (white surface, ink sidebar, mint accents) and rebranded to CrossFit Leiden. */

function DashDonut({ segments, total, size = 124, stroke = 17, center, sub }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const sum = total || segments.reduce((a, s) => a + s.value, 0);
  let off = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ flexShrink: 0 }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--bg-soft)" strokeWidth={stroke} />
      <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
        {segments.map((s, i) => {
          const len = c * (s.value / sum);
          const seg = (
            <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color}
              strokeWidth={stroke} strokeDasharray={`${Math.max(len - 2, 0)} ${c - Math.max(len - 2, 0)}`}
              strokeDashoffset={-off} strokeLinecap="round" />
          );
          off += len;
          return seg;
        })}
      </g>
      <text x="50%" y={sub ? '46%' : '52%'} textAnchor="middle" dominantBaseline="middle"
        style={{ fontSize: size * 0.28, fontWeight: 800, fill: 'var(--ink)', letterSpacing: '-.03em' }}>{center}</text>
      {sub && <text x="50%" y="63%" textAnchor="middle" dominantBaseline="middle"
        style={{ fontSize: size * 0.092, fontWeight: 600, fill: 'var(--fg3)' }}>{sub}</text>}
    </svg>
  );
}

function Dashboard({ scale = 1, variant = 'leads' }) {
  useLucide();
  const p = GO.product;
  const o = p.taskOverview;
  const tasksView = variant === 'tasks';
  const card = { background: '#fff', border: '1px solid var(--border)', borderRadius: 14, padding: 14 };
  const cardTitle = { fontSize: 11.5, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-.01em', marginBottom: 12 };

  const nav = tasksView ? [
    ['layout-dashboard', 'Dashboard'], ['message-circle', 'Gesprekken'], ['calendar', 'Kalenders'],
    ['users', 'Contacten'], ['list-checks', 'Taken', true], ['__div', ''],
    ['megaphone', 'Marketing'], ['globe', 'Sites'], ['star', 'Reputatie'],
  ] : [
    ['layout-dashboard', 'Dashboard', true], ['message-circle', 'Gesprekken'], ['calendar', 'Kalenders'],
    ['users', 'Contacten'], ['shuffle', 'Leads'], ['__div', ''],
    ['megaphone', 'Marketing'], ['globe', 'Sites'], ['star', 'Reputatie'],
  ];

  return (
    <div style={{ width: 560, transform: `scale(${scale})`, transformOrigin: 'top left',
      background: '#fff', borderRadius: 20, boxShadow: 'var(--shadow-lg)', border: '1px solid var(--border)', overflow: 'hidden', display: 'flex' }}>
      {/* Sidebar */}
      <aside style={{ background: 'var(--ink)', color: '#fff', width: 150, flexShrink: 0, padding: '14px 12px', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '0 4px', marginBottom: 14 }}>
          <img src={GO.A + 'gear.png'} style={{ width: 20, height: 20 }} alt="" />
          <span style={{ fontWeight: 800, fontSize: 13, letterSpacing: '-.02em' }}>GymOps</span>
        </div>

        {/* workspace switcher */}
        <div style={{ background: 'var(--surface-dark-2)', border: '1px solid rgba(255,255,255,.07)', borderRadius: 9, padding: '7px 8px', display: 'flex', alignItems: 'center', gap: 7, marginBottom: 9 }}>
          <div style={{ width: 22, height: 22, borderRadius: 6, background: 'var(--mint)', color: '#fff', fontSize: 9, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{p.initials}</div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.workspace}</div>
            <div style={{ fontSize: 8.5, color: 'rgba(255,255,255,.5)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.location}</div>
          </div>
          <Icon data-lucide="chevrons-up-down" style={{ width: 12, height: 12, color: 'rgba(255,255,255,.5)', flexShrink: 0 }}></Icon>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,.06)', borderRadius: 8, padding: '6px 8px', marginBottom: 12 }}>
          <Icon data-lucide="search" style={{ width: 12, height: 12, color: 'rgba(255,255,255,.45)' }}></Icon>
          <span style={{ fontSize: 10, color: 'rgba(255,255,255,.45)' }}>Zoeken</span>
          <span style={{ marginLeft: 'auto', fontSize: 8.5, color: 'rgba(255,255,255,.35)', border: '1px solid rgba(255,255,255,.15)', borderRadius: 4, padding: '1px 4px' }}>⌘K</span>
        </div>

        {nav.map(([i, t, a], k) => i === '__div'
          ? <div key={k} style={{ height: 1, background: 'rgba(255,255,255,.08)', margin: '8px 4px' }} />
          : (
            <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 11.5, padding: '7px 8px', borderRadius: 8, marginBottom: 2,
              fontWeight: a ? 700 : 500, background: a ? 'rgba(52,211,153,.14)' : 'transparent', color: a ? 'var(--mint-light)' : 'rgba(255,255,255,.7)' }}>
              <Icon data-lucide={i} style={{ width: 14, height: 14 }}></Icon><span>{t}</span>
            </div>
          ))}

        <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', gap: 8, padding: '12px 4px 0' }}>
          <Icon data-lucide="settings" style={{ width: 14, height: 14, color: 'rgba(255,255,255,.6)' }}></Icon>
          <span style={{ fontSize: 11, color: 'rgba(255,255,255,.6)' }}>Instellingen</span>
        </div>
      </aside>

      {/* Content */}
      <div style={{ background: 'var(--bg-soft)', flex: 1, padding: 14, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h4 style={{ fontSize: 15, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-.02em' }}>{tasksView ? 'Taken' : 'Dashboard'}</h4>
          <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--fg2)', background: '#fff', border: '1px solid var(--border)', borderRadius: 8, padding: '5px 9px', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Icon data-lucide="calendar" style={{ width: 11, height: 11, color: 'var(--fg3)' }}></Icon> {tasksView ? 'Deze week' : 'Laatste 30 dagen'}
          </span>
        </div>

        {tasksView ? (
        <React.Fragment>
          {/* stat cards */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 9, marginBottom: 9 }}>
            {[
              { label: 'Openstaand', value: o.open, icon: 'circle-dot', tone: 'plain' },
              { label: 'Afgerond', value: o.done, icon: 'circle-check-big', tone: 'mint' },
              { label: 'Verlopen', value: 2, icon: 'alert-triangle', tone: 'warn' },
            ].map(t => {
              const col = t.tone === 'warn' ? '#B45309' : t.tone === 'mint' ? 'var(--mint-deep)' : 'var(--ink)';
              return (
                <div key={t.label} style={card}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 9 }}>
                    <Icon data-lucide={t.icon} style={{ width: 13, height: 13, color: t.tone === 'plain' ? 'var(--fg3)' : col }}></Icon>
                    <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--fg2)', whiteSpace: 'nowrap' }}>{t.label}</span>
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1, color: col }}>{t.value}</div>
                </div>
              );
            })}
          </div>

          {/* per coach */}
          <div style={{ ...card, marginBottom: 9 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--ink)' }}>Per coach</div>
              <span style={{ fontSize: 9, fontWeight: 700, color: 'var(--mint-deep)', background: 'var(--mint-tint)', borderRadius: 6, padding: '3px 7px' }}>Afgerond</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              {o.coaches.map(c => (
                <div key={c.name}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
                    <span style={{ fontSize: 10, color: 'var(--fg2)' }}>{c.name}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      {c.flag && <span style={{ fontSize: 8.5, fontWeight: 700, color: '#B45309', background: 'rgba(245,158,11,.14)', borderRadius: 999, padding: '2px 7px' }}>{c.flag}</span>}
                      <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--ink)' }}>{c.done}/{c.total}</span>
                    </div>
                  </div>
                  <div style={{ height: 8, background: 'var(--bg-soft)', borderRadius: 5, overflow: 'hidden' }}>
                    <div style={{ width: (c.done / c.total * 100) + '%', height: '100%', borderRadius: 5, background: c.flag ? 'linear-gradient(90deg, #F59E0B, #FBBF24)' : 'linear-gradient(90deg, var(--mint-deep), var(--mint-light))' }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </React.Fragment>
        ) : (
        <React.Fragment>
        <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 9, marginBottom: 9 }}>
          {/* Opportunity status */}
          <div style={card}>
            <div style={cardTitle}>Opportunity-status</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <DashDonut segments={p.oppStatus} total={p.oppTotal} center={p.oppTotal} sub="opportunities" />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7, flex: 1, minWidth: 0 }}>
                {p.oppStatus.map(s => (
                  <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ width: 9, height: 9, borderRadius: 3, background: s.color, flexShrink: 0 }} />
                    <span style={{ fontSize: 10.5, color: 'var(--fg2)', flex: 1, whiteSpace: 'nowrap' }}>{s.label}</span>
                    <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--ink)' }}>{s.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Conversion */}
          <div style={{ ...card, display: 'flex', flexDirection: 'column' }}>
            <div style={cardTitle}>Leadconversie</div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1 }}>
              <DashDonut segments={[{ value: p.conversion, color: 'var(--mint)' }, { value: 100 - p.conversion, color: 'var(--bg-soft)' }]}
                total={100} size={104} stroke={15} center={p.conversion + '%'} />
            </div>
            <div style={{ textAlign: 'center', marginTop: 4 }}>
              <div style={{ fontSize: 9.5, color: 'var(--fg3)' }}>Gewonnen omzet</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-.02em' }}>€37.228</div>
            </div>
          </div>
        </div>

        {/* Funnel */}
        <div style={card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--ink)' }}>Funnel</div>
            <span style={{ fontSize: 9, fontWeight: 700, color: 'var(--mint-deep)', background: 'var(--mint-tint)', borderRadius: 6, padding: '3px 7px' }}>Free intro pijplijn</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {p.funnel.map((f, i) => (
              <div key={f.label} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 10, color: 'var(--fg2)', width: 118, flexShrink: 0, whiteSpace: 'nowrap' }}>{f.label}</span>
                <div style={{ flex: 1, height: 16, background: 'var(--bg-soft)', borderRadius: 5, overflow: 'hidden' }}>
                  <div style={{ width: f.pct + '%', height: '100%', borderRadius: 5,
                    background: 'linear-gradient(90deg, var(--mint-deep), var(--mint-light))' }} />
                </div>
                <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--ink)', width: 30, textAlign: 'right' }}>{f.pct}%</span>
              </div>
            ))}
          </div>
        </div>
        </React.Fragment>
        )}
      </div>
    </div>
  );
}

/* ============================ Postcard.jsx ============================ */
/* Postcard — the handwritten "ansichtkaart" graphic, shared by the home
   ledenervaring section and the ledenervaring detail page. The message writes
   itself line-by-line when scrolled into view (.pc-wrap.in .write). */
function Postcard() {
  useLucide();
  const L = GO.leden;
  const msg = [
    { t: 'Hey Lisa,', s: 28, w: 600, c: 'var(--ink)', mt: 0, d: 0.35, du: 0.5 },
    { t: 'Wat ben jij goed bezig.', s: 21, w: 500, c: '#3a4150', mt: 12, d: 0.9, du: 0.55 },
    { t: 'Je werkt hard en het', s: 21, w: 500, c: '#3a4150', mt: 3, d: 1.5, du: 0.5 },
    { t: 'resultaat mag er zijn.', s: 21, w: 500, c: '#3a4150', mt: 3, d: 2.05, du: 0.5 },
    { t: 'Wij zijn trots op je!', s: 21, w: 500, c: '#3a4150', mt: 3, d: 2.6, du: 0.5 },
    { t: 'Team CF Zuidlaren', s: 20, w: 600, c: '#3a4150', mt: 18, d: 3.25, du: 0.5 },
  ];
  const address = ['Lisa de Boer', 'Stationsweg 7', '9471 AB  Zuidlaren'];
  return (
    <div className="pc-wrap" data-reveal style={{ flex: 1, display: 'flex', justifyContent: 'center', minWidth: 0 }}>
      <div style={{ position: 'relative', width: '100%', maxWidth: 490, display: 'flex', justifyContent: 'center' }}>
        <div style={{ position: 'absolute', inset: -16, background: 'radial-gradient(120% 120% at 28% 18%, var(--mint-tint), transparent 68%)', borderRadius: 30, zIndex: 0 }} />
        <div className="postcard" style={{ position: 'relative', zIndex: 1, transform: 'rotate(-1.6deg)' }}>
          <div className="stamp">
            <Icon data-lucide="trophy" style={{ width: 22, height: 22, color: 'var(--mint-deep)' }}></Icon>
            <span style={{ fontSize: 8, fontWeight: 800, letterSpacing: '.1em', color: 'var(--mint-deep)' }}>GYMOPS</span>
          </div>
          <div className="postmark">
            <span style={{ fontSize: 8, fontWeight: 800, letterSpacing: '.05em' }}>ZUIDLAREN</span>
            <span style={{ fontSize: 10, fontWeight: 700 }}>31 · 05</span>
            <span style={{ fontSize: 7, letterSpacing: '.16em' }}>NEDERLAND</span>
          </div>
          <div style={{ display: 'flex', height: '100%', gap: 18 }}>
            <div style={{ flex: 1.25, display: 'flex', flexDirection: 'column', paddingRight: 4 }}>
              {msg.map((l, i) => (
                <span key={i} className="handwriting write" style={{ display: 'block', whiteSpace: 'nowrap', fontSize: l.s, fontWeight: l.w, color: l.c, lineHeight: 1.3, marginTop: l.mt, animationDelay: l.d + 's', animationDuration: l.du + 's' }}>{l.t}</span>
              ))}
            </div>
            <div style={{ width: 1, background: 'rgba(10,10,15,.13)', alignSelf: 'stretch' }}></div>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 13, paddingBottom: 2 }}>
              {address.map((a, i) => (
                <div key={i} style={{ borderBottom: '1px solid rgba(10,10,15,.18)', paddingBottom: 2 }}>
                  <span className="handwriting write" style={{ display: 'block', fontSize: 16, fontWeight: 500, color: '#3a4150', animationDelay: (3.4 + i * 0.25) + 's', animationDuration: '0.4s' }}>{a}</span>
                </div>
              ))}
            </div>
          </div>
          <div style={{ position: 'absolute', left: -14, bottom: -16, display: 'flex', alignItems: 'center', gap: 7, background: '#fff', border: '1px solid var(--border)', borderRadius: 999, padding: '8px 14px', boxShadow: 'var(--shadow-card)', zIndex: 2 }}>
            <Icon data-lucide="sparkles" style={{ width: 15, height: 15, color: 'var(--mint-deep)' }}></Icon>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--fg2)' }}>{L.card.foot}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================ DetailBits.jsx ============================ */
/* Shared building blocks for the GymOps feature detail pages
   (leadopvolging / ledenervaring / team-aansturing).
   FeatureRow = alternating checkerboard row; MiniGrid = compact feature grid;
   ConversionBand = the 22% -> 61% signature stat; plus a few flat mockups. */

function FeatureRow({ icon, title, body, flip, visual, soft }) {
  const m = useIsMobile();
  const text = (
    <div data-reveal style={{ flex: 1 }}>
      <div className="icon-chip" style={{ width: 56, height: 56, borderRadius: 16, marginBottom: 22 }}><Icon data-lucide={icon}></Icon></div>
      <h2 style={{ fontSize: 'clamp(24px,3vw,36px)' }}>{title}</h2>
      {body.split('\n\n').map((p, i) => (
        <p key={i} style={{ fontSize: 17, lineHeight: 1.65, color: 'var(--fg3)', marginTop: 14, maxWidth: 460 }}>{p}</p>
      ))}
    </div>
  );
  const vis = (
    <div data-reveal className="gfx-warm" style={{ flex: 1, display: 'flex', justifyContent: 'center', minWidth: 0, width: m ? '100%' : undefined }}>{visual}</div>
  );
  return (
    <section className={'section' + (soft ? ' section-soft' : '')} style={{ padding: m ? '44px 0' : '72px 0' }}>
      <div className="wrap" style={{ display: 'flex', flexDirection: m ? 'column' : 'row', gap: m ? 36 : 72, alignItems: 'center' }}>
        {(!m && flip) ? <React.Fragment>{vis}{text}</React.Fragment> : <React.Fragment>{text}{vis}</React.Fragment>}
      </div>
    </section>
  );
}

function MiniGrid({ eyebrow, title, items, plain }) {
  const m = useIsMobile();
  return (
    <section className={'section' + (plain ? '' : ' section-soft')}>
      <div className="wrap">
        <SectionHead eyebrow={eyebrow} title={title} />
        <div style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : 'repeat(3, 1fr)', gap: 24, marginTop: 48 }} data-reveal-stagger>
          {items.map((it, i) => (
            <div key={i} className="card" style={{ padding: 28, display: 'flex', flexDirection: 'column' }}>
              <div className="icon-chip" style={{ marginBottom: 16 }}><Icon data-lucide={it.icon}></Icon></div>
              <h4 style={{ fontSize: 18 }}>{it.title}</h4>
              <p style={{ fontSize: 14.5, lineHeight: 1.6, color: 'var(--fg3)', marginTop: 9 }}>{it.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* 22% -> 61% conversion band + a simple funnel. Dark. */
function ConversionBand() {
  const m = useIsMobile();
  const funnel = [
    { label: 'Leads binnen', val: '1.000', w: 100 },
    { label: 'Gereageerd', val: '920', w: 86 },
    { label: 'Kennismaking geboekt', val: '740', w: 70 },
    { label: 'Nieuw lid', val: '610', w: 54, hot: true },
  ];
  return (
    <section className="section-dark" style={{ padding: m ? '56px 0' : '88px 0' }}>
      <div className="wrap" style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : '1fr 1fr', gap: m ? 40 : 64, alignItems: 'center' }}>
        <div data-reveal>
          <div className="eyebrow eyebrow-dark" style={{ marginBottom: 12 }}>Leadconversie</div>
          <h2 style={{ color: '#fff', fontSize: 'clamp(26px,3.4vw,42px)' }}>Van interesse naar ingeschreven</h2>
          <p style={{ fontSize: 17, lineHeight: 1.6, color: 'rgba(255,255,255,.6)', marginTop: 16, maxWidth: 420 }}>Snelheid en consistentie maken het verschil. GymOps gyms zien hun leadconversie meetbaar omhoog gaan in het eerste kwartaal.</p>
          <div style={{ marginTop: 32, display: 'flex', flexDirection: 'column', gap: 22 }}>
            {[['Zonder GymOps', 22, 'rgba(255,255,255,.3)', 'rgba(255,255,255,.7)'], ['Met GymOps', 61, 'var(--mint)', 'var(--mint-light)']].map(([lab, pct, bar, txt]) => (
              <div key={lab}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginBottom: 8 }}>
                  <span style={{ color: 'rgba(255,255,255,.7)' }}>{lab}</span>
                  <span style={{ fontWeight: 800, color: txt }}>{pct}%</span>
                </div>
                <div style={{ height: 12, borderRadius: 999, background: 'rgba(255,255,255,.1)', overflow: 'hidden' }}>
                  <div style={{ width: pct + '%', height: '100%', borderRadius: 999, background: bar }} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div data-reveal style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          {funnel.map((f, i) => (
            <React.Fragment key={i}>
              <div style={{ width: f.w + '%', minWidth: 180, background: f.hot ? 'var(--mint)' : 'rgba(255,255,255,.06)', border: f.hot ? 'none' : '1px solid rgba(255,255,255,.1)', borderRadius: 16, padding: '15px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: f.hot ? 'var(--shadow-mint)' : 'none' }}>
                <span style={{ fontSize: 14, fontWeight: f.hot ? 800 : 600, color: '#fff' }}>{f.label}</span>
                <span style={{ fontSize: 15, fontWeight: 800, color: '#fff' }}>{f.val}</span>
              </div>
              {i < funnel.length - 1 && <Icon data-lucide="chevron-down" style={{ width: 18, height: 18, color: 'rgba(255,255,255,.3)' }}></Icon>}
            </React.Fragment>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---- small flat mockups (used as FeatureRow visuals) ---- */
function MockCard({ children, w = 360 }) {
  return <div className="card" style={{ width: '100%', maxWidth: w, padding: 22 }}>{children}</div>;
}

function ChannelsMock() {
  const rows = [['globe', 'Website-formulier', 'net nu'], ['megaphone', 'Meta Ads lead form', '8 min'], ['qr-code', 'QR-code in de gym', '2 uur'], ['at-sign', 'Instagram DM', 'vanmorgen']];
  return (
    <MockCard>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <span style={{ fontWeight: 800, fontSize: 16, color: 'var(--fg1)' }}>Nieuwe leads vandaag</span>
        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--mint-deep)', background: 'var(--mint-tint)', borderRadius: 999, padding: '4px 10px' }}>4 binnen</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        {rows.map(([ic, t, when]) => (
          <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: 11, background: 'var(--bg-soft)', borderRadius: 12 }}>
            <div style={{ width: 36, height: 36, borderRadius: 999, background: 'var(--ink)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon data-lucide={ic} style={{ width: 16, height: 16 }}></Icon></div>
            <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color: 'var(--fg1)' }}>{t}</span>
            <span style={{ fontSize: 12, color: 'var(--fg3)' }}>{when}</span>
          </div>
        ))}
      </div>
    </MockCard>
  );
}

function SlotsMock() {
  const slots = [['ma 9:00', false], ['ma 18:00', false], ['di 10:30', true], ['wo 19:00', false]];
  return (
    <MockCard w={340}>
      <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--fg1)' }}>Plan je kennismaking</div>
      <p style={{ fontSize: 13, color: 'var(--fg3)', margin: '4px 0 16px' }}>Alleen tijden die jou en je coach uitkomen</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {slots.map(([t, on]) => (
          <div key={t} style={{ textAlign: 'center', padding: '14px 0', borderRadius: 12, fontSize: 14, fontWeight: 700,
            background: on ? 'var(--mint)' : 'var(--bg-soft)', color: on ? '#fff' : 'var(--fg2)', border: on ? 'none' : '1px solid var(--border)', boxShadow: on ? 'var(--shadow-mint)' : 'none' }}>{t}</div>
        ))}
      </div>
      <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--fg3)' }}>
        <Icon data-lucide="calendar-check" style={{ width: 16, height: 16, color: 'var(--mint-deep)' }}></Icon> Bevestigd bij Sander én coach Sanne
      </div>
    </MockCard>
  );
}

function FollowupMock() {
  const steps = [['Dag 0 — Eerste WhatsApp en e-mail', true], ['Dag 1 — Herinnering WhatsApp', true], ['Dag 3 — Persoonlijk bericht coach', true], ['Dag 7 — Laatste check via e-mail', false]];
  return (
    <MockCard w={360}>
      <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--mint-deep)', marginBottom: 18 }}>Opvolging Sander V. · geen reactie</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {steps.map(([t, done]) => (
          <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 32, height: 32, borderRadius: 999, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: done ? 'var(--mint)' : 'var(--bg-soft)', border: done ? 'none' : '2px dashed var(--border-strong)' }}>
              {done && <Icon data-lucide="check" style={{ width: 15, height: 15, color: '#fff' }}></Icon>}
            </div>
            <span style={{ fontSize: 14, fontWeight: 700, color: done ? 'var(--fg1)' : 'var(--fg3)' }}>{t}</span>
          </div>
        ))}
      </div>
    </MockCard>
  );
}

function ReviewMock() {
  return (
    <MockCard w={340}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <img src={GO.A + 'integ-google.webp'} alt="Google" style={{ height: 22, width: 'auto' }} />
        <div style={{ display: 'flex', gap: 2, color: 'var(--amber)' }}>
          {Array.from({ length: 5 }).map((_, i) => <Icon key={i} data-lucide="star" style={{ width: 16, height: 16, fill: 'currentColor' }}></Icon>)}
        </div>
      </div>
      <p style={{ fontSize: 15, lineHeight: 1.55, color: 'var(--fg2)' }}>"Beste gym van Zuidlaren. Persoonlijke coaching en een topcommunity. Aanrader!"</p>
      <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--fg1)' }}>Sanne K.</span>
        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--mint-deep)', background: 'var(--mint-tint)', borderRadius: 999, padding: '4px 10px' }}>253 reviews</span>
      </div>
    </MockCard>
  );
}

/* AgendasMock — meerdere agenda's per afspraaktype met beschikbaarheid (team). */
function AgendasMock() {
  const lanes = [
    { name: 'Personal training', coach: 'Coach Sanne', free: 6, icon: 'dumbbell' },
    { name: 'Intake nieuwe leden', coach: 'Coach Tim', free: 4, icon: 'clipboard-list' },
    { name: 'Voedingsintake', coach: 'Coach Noa', free: 3, icon: 'apple' },
    { name: 'Kennismaking', coach: 'Heel het team', free: 9, icon: 'handshake' },
  ];
  return (
    <MockCard w={360}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <span style={{ fontWeight: 800, fontSize: 16, color: 'var(--fg1)' }}>Agenda's & beschikbaarheid</span>
        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--mint-deep)', background: 'var(--mint-tint)', borderRadius: 999, padding: '4px 10px' }}>deze week</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {lanes.map((l) => (
          <div key={l.name} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 12px', borderRadius: 12, background: 'var(--bg-soft)', border: '1px solid var(--border)' }}>
            <div className="icon-chip" style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0 }}><Icon data-lucide={l.icon} style={{ width: 17, height: 17, color: 'var(--mint-deep)' }}></Icon></div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--fg1)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.name}</div>
              <div style={{ fontSize: 11.5, color: 'var(--fg3)' }}>{l.coach}</div>
            </div>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--mint-deep)', background: 'var(--mint-tint)', borderRadius: 999, padding: '4px 10px', flexShrink: 0 }}>{l.free} vrij</span>
          </div>
        ))}
      </div>
    </MockCard>
  );
}

/* AbsenceBoard — scherpe nabouw van de GymOps afwezigheids-pijplijn. Vijf fases
   van 'recent geweest' tot 'lang afwezig', verzonnen namen, swipebaar op mobiel. */
function AbsenceBoard() {
  const m = useIsMobile();
  const cols = [
    { title: 'Recent geweest', count: 207, accent: '#15803D', head: 'rgba(22,163,74,.12)',
      cards: [{ n: 'Sven Maas', abo: 'Onbeperkt', les: '18 jun', badge: 3 }, { n: 'Iris Bos', abo: '3x per week', les: '17 jun', badge: 4 }, { n: 'Daan Mulder', abo: '2x per week', les: '18 jun', badge: 1 }] },
    { title: '14 dagen niet geweest', count: 16, accent: 'var(--mint-deep)', head: 'var(--mint-tint)',
      cards: [{ n: 'Lisa Bakker', abo: '2x per week', les: '5 jun', badge: 2 }, { n: 'Tom Visser', abo: 'Onbeperkt', les: '4 jun', badge: 4 }] },
    { title: '21 dagen niet geweest', count: 9, accent: '#B45309', head: 'rgba(245,158,11,.14)',
      cards: [{ n: 'Eva Smit', abo: '3x per week', les: '29 mei', badge: 2 }, { n: 'Joris Peters', abo: '2x per week', les: '28 mei', badge: 1 }] },
    { title: '28 dagen niet geweest', count: 5, accent: '#BE185D', head: 'rgba(236,72,153,.12)',
      cards: [{ n: 'Noor van Dijk', abo: 'Onbeperkt', les: '22 mei', badge: 5 }] },
    { title: 'Lang afwezig', count: 3, accent: '#B91C1C', head: 'rgba(220,38,38,.10)',
      cards: [{ n: 'Femke Jansen', abo: '2x per week', les: '14 apr', badge: 4 }] },
  ];
  const initials = (n) => n.split(' ').filter((w) => w[0] === w[0].toUpperCase()).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const cardIcons = ['phone', 'message-circle', 'tag', 'file-text', 'calendar'];
  return (
    <React.Fragment>
      <div className="card" style={{ padding: 0, overflow: 'hidden', width: 'fit-content', maxWidth: '100%', margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          {cols.map((col, ci) => (
            <div key={col.title} style={{ flex: '0 0 auto', width: 200, borderRight: ci < cols.length - 1 ? '1px solid var(--border)' : 'none' }}>
              <div style={{ background: col.head, padding: '12px 14px', borderBottom: '1px solid var(--border)' }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: col.accent, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{col.title}</div>
                <div style={{ fontSize: 10.5, color: 'var(--fg3)', marginTop: 3 }}>{col.count} leden</div>
              </div>
              <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 10, background: 'var(--bg-soft)' }}>
                {col.cards.map((cd) => (
                  <div key={cd.n} style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 10, padding: '10px 11px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--fg1)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cd.n}</span>
                      <div style={{ width: 22, height: 22, borderRadius: 999, background: 'var(--ink)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 8.5, fontWeight: 700, flexShrink: 0 }}>{initials(cd.n)}</div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--fg3)', marginBottom: 3 }}><span>Abonnement:</span><span style={{ color: 'var(--fg2)' }}>{cd.abo}</span></div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--fg3)', marginBottom: 9 }}><span>Laatste les:</span><span style={{ color: 'var(--fg2)' }}>{cd.les}</span></div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, color: 'var(--fg3)' }}>
                      {cardIcons.map((ic, k) => (
                        <span key={ic} style={{ position: 'relative', display: 'inline-flex' }}>
                          <Icon data-lucide={ic} style={{ width: 13, height: 13 }}></Icon>
                          {k === 3 && <span style={{ position: 'absolute', top: -6, right: -7, fontSize: 7, fontWeight: 700, color: '#fff', background: 'var(--mint)', borderRadius: 999, minWidth: 12, height: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 2px' }}>{cd.badge}</span>}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      {m && (
        <div className="scrollscene-dots" style={{ marginTop: 16 }} aria-hidden="true">
          {[0, 1, 2].map((i) => <span key={i} className={'ssd' + (i === 0 ? ' on' : '')} />)}
        </div>
      )}
    </React.Fragment>
  );
}

function NoteMock() {
  return (
    <div data-reveal style={{ position: 'relative' }}>
      <div style={{ position: 'absolute', inset: -16, background: 'linear-gradient(135deg, var(--mint-tint), rgba(16,185,129,.08))', borderRadius: 28, zIndex: 0 }} />
      <div style={{ position: 'relative', zIndex: 1, background: '#FBFAF7', border: '1px solid #ECE7DD', borderRadius: 16, padding: 34, maxWidth: 360, transform: 'rotate(-1.2deg)', boxShadow: 'var(--shadow-card)' }}>
        <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--ink)' }}>Lieve Lisa,</div>
        <p style={{ fontSize: 17, lineHeight: 1.6, color: 'var(--fg2)', marginTop: 14 }}>Gefeliciteerd met je 100ste les! Geniet ervan, en tot dinsdag in de gym.</p>
        <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--fg3)', marginTop: 20 }}>— Sanne &amp; team Zuidlaren</p>
      </div>
    </div>
  );
}

function ReassignMock() {
  return (
    <MockCard w={360}>
      <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--fg3)', marginBottom: 14 }}>Coach Sanne · afwezig</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12, background: 'var(--bg-soft)', borderRadius: 12 }}>
        <div style={{ width: 38, height: 38, borderRadius: 999, background: 'var(--ink)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 14 }}>RH</div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--fg1)' }}>Ruby Henselmans bellen</div>
          <div style={{ fontSize: 12, color: 'var(--fg3)' }}>Openstaande taak</div>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, margin: '14px 0', fontSize: 13, fontWeight: 700, color: 'var(--mint-deep)' }}>
        <Icon data-lucide="arrow-down" style={{ width: 16, height: 16 }}></Icon> overgenomen door
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12, background: 'var(--mint-tint)', border: '1px solid rgba(16,185,129,.25)', borderRadius: 12 }}>
        <div style={{ width: 38, height: 38, borderRadius: 999, background: 'var(--mint)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 14 }}>DH</div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--fg1)' }}>Daan Hofman</div>
          <div style={{ fontSize: 12, color: 'var(--mint-deep)', fontWeight: 600 }}>In één klik overgenomen</div>
        </div>
        <Icon data-lucide="check-check" style={{ width: 18, height: 18, color: 'var(--mint-deep)' }}></Icon>
      </div>
    </MockCard>
  );
}


/* ============================ PageBits.jsx ============================ */
/* Shared building blocks for the inner GymOps pages. Dark hero that matches
   the home hero's treatment (dot-grid + faint mint glow), plus a small
   section-heading helper. Exposes to window. */

/* Shared header photo background with a brand-colour haze ("waas"). The gym
   photo sits at the very back via a CSS background-image (not render-blocking,
   so it never slows first paint); an ink->mint gradient washes over it in the
   GymOps brand colours so white headline text stays readable. Rendered as the
   first child of the position:relative hero containers (Hero + PageHero), with
   the existing mint glow + dot-grid layering on top. */
function HeaderBg({ position = 'center 30%' }) {
  return (
    <>
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0,
        backgroundImage: 'url(' + GO.A + 'gym-header.jpg)', backgroundSize: 'cover',
        backgroundPosition: position, backgroundRepeat: 'no-repeat', pointerEvents: 'none' }} />
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none',
        background: 'linear-gradient(152deg, rgba(10,10,15,.93) 0%, rgba(10,10,15,.82) 46%, rgba(11,16,15,.66) 72%, rgba(16,185,129,.40) 100%)' }} />
    </>
  );
}

function PageHero({ eyebrow, title, accent, sub, cta }) {
  return (
    <section style={{ position: 'relative', overflow: 'hidden', background: 'var(--ink)', color: '#fff' }}>
      <HeaderBg />
      {/* faint mint radial glow */}
      <div style={{ position: 'absolute', top: -180, right: -120, width: 640, height: 640, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(16,185,129,.20), transparent 62%)', filter: 'blur(20px)', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', top: -160, left: -140, width: 520, height: 520, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(52,211,153,.10), transparent 60%)', filter: 'blur(30px)', pointerEvents: 'none' }} />
      {/* dot grid */}
      <div style={{ position: 'absolute', inset: 0, backgroundImage: 'radial-gradient(rgba(255,255,255,.05) 1px, transparent 1px)', backgroundSize: '26px 26px', pointerEvents: 'none', maskImage: 'linear-gradient(to bottom, #000 40%, transparent)', WebkitMaskImage: 'linear-gradient(to bottom, #000 40%, transparent)' }} />
      <div className="wrap" style={{ position: 'relative', paddingTop: 150, paddingBottom: 96, textAlign: 'center' }}>
        <div className="eyebrow eyebrow-dark" data-reveal style={{ marginBottom: 18 }}>{eyebrow}</div>
        {accent
          ? <h1 data-reveal style={{ fontSize: 'clamp(34px,5vw,62px)', fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1.06, maxWidth: 920, margin: '0 auto', color: '#fff' }}>{title} <span style={{ color: 'var(--mint-light)' }}>{accent}</span></h1>
          : <SplitHeadline lines={[title]} style={{ fontSize: 'clamp(34px,5vw,62px)', fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1.06, maxWidth: 920, margin: '0 auto', color: '#fff' }} />}
        {sub && <p data-reveal style={{ fontSize: 19, lineHeight: 1.6, color: 'rgba(255,255,255,.72)', maxWidth: 620, margin: '24px auto 0' }}>{sub}</p>}
        {cta && (
          <div data-reveal style={{ display: 'flex', flexWrap: 'wrap', gap: 14, justifyContent: 'center', marginTop: 36 }}>
            <a href={BOOKING_URL} onClick={openLeadFormClick} className="btn btn-primary">{cta.primary}<Icon data-lucide="arrow-right"></Icon></a>
            {cta.secondary && <a href={BOOKING_URL} onClick={openLeadFormClick} className="btn btn-outline-light">{cta.secondary}</a>}
          </div>
        )}
      </div>
    </section>
  );
}

function SectionHead({ eyebrow, title, sub, align = 'center', dark = false, max = 640 }) {
  return (
    <div data-reveal style={{ textAlign: align, maxWidth: align === 'center' ? max : 'none', margin: align === 'center' ? '0 auto' : 0 }}>
      {eyebrow && <div className={'eyebrow' + (dark ? ' eyebrow-dark' : '')} style={{ marginBottom: 14 }}>{eyebrow}</div>}
      <h2 style={{ color: dark ? '#fff' : 'var(--fg1)' }}>{title}</h2>
      {sub && <p style={{ fontSize: 18, lineHeight: 1.6, marginTop: 16, color: dark ? 'rgba(255,255,255,.7)' : 'var(--fg3)' }}>{sub}</p>}
    </div>
  );
}


/* ============================ LeadFormModal.jsx ============================ */
/* Lead-popup in GymOps-stijl. Contactgegevens en optioneel het huidige
   reserveringssysteem gaan naar GoHighLevel; daarna kiest de bezoeker een tijd. */
function LeadFormModal() {
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [bookingContact, setBookingContact] = useState(null);
  const flowVersion = React.useRef(0);
  const close = () => { flowVersion.current += 1; setOpen(false); };
  const [form, setForm] = useState({ name: '', gym: '', email: '', phone: '', bookingSystem: '', bookingSystemOther: '' });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    const on = () => { flowVersion.current += 1; setForm({ name: '', gym: '', email: '', phone: '', bookingSystem: '', bookingSystemOther: '' }); setBookingContact(null); setSending(false); setOpen(true); };
    window.addEventListener(LEAD_EVENT, on);
    return () => window.removeEventListener(LEAD_EVENT, on);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') { flowVersion.current += 1; setOpen(false); } };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open]);

  if (!open) return null;
  if (bookingContact) return <BookingCalendar contact={bookingContact} onClose={close} />;

  const submit = async (e) => {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    const requestVersion = flowVersion.current;
    const name = form.name.trim();
    const parts = name.split(/\s+/);
    const firstName = parts.shift() || '';
    const lastName = parts.join(' ');
    const bookingSystem = form.bookingSystem === 'Ander systeem'
      ? form.bookingSystemOther.trim() || 'Ander systeem'
      : form.bookingSystem;
    /* GoHighLevel weigert een text/plain body, dus sturen we expliciet JSON.
       GHL beantwoordt de CORS-preflight (Allow-Origin *), dus dit komt netjes aan.
       Daarna openen we de agenda met de ingevulde contactgegevens. */
    try {
      await fetch(GHL_WEBHOOK_URL, {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          first_name: firstName, last_name: lastName, full_name: name, name,
          email: form.email.trim(), phone: form.phone.trim(),
          gym_name: form.gym.trim(), company_name: form.gym.trim(),
          ...(bookingSystem ? { booking_system: bookingSystem } : {}),
          source: 'GymOps website', tags: 'website lead', tag: 'website lead',
          page: typeof window !== 'undefined' ? window.location.pathname : '',
        }),
      });
    } catch (_) { /* fire-and-forget: bezoeker mag niet vastlopen */ }
    if (requestVersion !== flowVersion.current) return;
    setSending(false);
    setBookingContact({ first_name: firstName, last_name: lastName, email: form.email.trim(), phone: form.phone.trim() });
  };

  return (
    <div className="lead-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="lead-modal" role="dialog" aria-modal="true" aria-label="Plan je gratis kennismaking">
        <div className="lead-modal-head">
          {/* mint-gloed + dot-grid, identiek aan de hero */}
          <div className="lead-glow" />
          <div className="lead-dots" />
          <button type="button" className="lead-close" aria-label="Sluiten" onClick={close}>
            <Icon data-lucide="x" style={{ width: 17, height: 17 }}></Icon>
          </button>
          <div className="lead-chip"><Icon data-lucide="calendar-check" style={{ width: 22, height: 22, color: 'var(--mint-light)' }}></Icon></div>
          <div className="eyebrow eyebrow-dark lead-eyebrow" style={{ marginBottom: 10 }}>Gratis demo</div>
          <div style={{ position: 'relative', fontSize: 'clamp(20px,5.2vw,24px)', fontWeight: 800, color: '#fff', letterSpacing: '-.025em', lineHeight: 1.12, paddingRight: 24 }}>Plan een demo van 30 minuten</div>
        </div>
        <div className="lead-modal-body">
          <p style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--fg3)', margin: '0 0 18px' }}>We laten je zien hoe het systeem kan werken voor jouw gym. Vul je gegevens in, daarna kies je direct zelf een moment dat jou uitkomt.</p>
          <form onSubmit={submit}>
            <div className="lead-grid">
              <div>
                <label className="lead-label" htmlFor="lf-name">Naam *</label>
                <input id="lf-name" className="lead-input" type="text" required placeholder="Voornaam Achternaam" value={form.name} onChange={set('name')} autoComplete="name" />
              </div>
              <div>
                <label className="lead-label" htmlFor="lf-gym">Naam van je gym *</label>
                <input id="lf-gym" className="lead-input" type="text" required placeholder="CrossFit Zuidlaren" value={form.gym} onChange={set('gym')} autoComplete="organization" />
              </div>
              <div>
                <label className="lead-label" htmlFor="lf-email">E-mailadres *</label>
                <input id="lf-email" className="lead-input" type="email" required placeholder="naam@email.nl" value={form.email} onChange={set('email')} autoComplete="email" />
              </div>
              <div>
                <label className="lead-label" htmlFor="lf-phone">Telefoonnummer *</label>
                <input id="lf-phone" className="lead-input" type="tel" required placeholder="06 12 34 56 78" value={form.phone} onChange={set('phone')} autoComplete="tel" />
              </div>
              <div className="lead-field-wide">
                <label className="lead-label" htmlFor="lf-booking-system">Welk reserveringssysteem gebruik je? <span className="lead-optional">(optioneel)</span></label>
                <select id="lf-booking-system" name="booking_system" className="lead-input" value={form.bookingSystem}
                  aria-describedby="lf-booking-system-help"
                  onChange={(e) => setForm((f) => ({ ...f, bookingSystem: e.target.value, bookingSystemOther: '' }))}>
                  <option value="">Kies je huidige systeem</option>
                  {BOOKING_SYSTEMS.map((system) => <option key={system} value={system}>{system}</option>)}
                </select>
                <p id="lf-booking-system-help" className="lead-field-help">Dan stemmen we de demo af op jouw gym. GymOps werkt ook zonder koppeling.</p>
              </div>
              {form.bookingSystem === 'Ander systeem' && <div className="lead-field-wide">
                <label className="lead-label" htmlFor="lf-booking-system-other">Naam van je reserveringssysteem <span className="lead-optional">(optioneel)</span></label>
                <input id="lf-booking-system-other" className="lead-input" type="text" maxLength={120}
                  placeholder="Vul de naam van je systeem in" value={form.bookingSystemOther} onChange={set('bookingSystemOther')} />
              </div>}
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', marginTop: 18 }} disabled={sending}>
              {sending ? 'Versturen…' : <React.Fragment>Aanvragen<Icon data-lucide="arrow-right"></Icon></React.Fragment>}
            </button>
            <p className="lead-foot" style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--fg3)', textAlign: 'center', margin: '12px 0 0' }}>We nemen persoonlijk contact met je op. Geen spam.</p>
          </form>
        </div>
      </div>
    </div>
  );
}

/* ============================ Nav.jsx ============================ */
/* Sticky navbar — transparent over the dark hero, white+blur after scroll.
   On mobile: logo + hamburger that opens a full-width menu panel. */
const { useState: useNavState, useEffect: useNavEffect } = React;

function Nav({ current }) {
  const [scrolled, setScrolled] = useNavState(false);
  const [open, setOpen] = useNavState(false);
  const m = useIsMobile();
  useNavEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useNavEffect(() => { if (!m) setOpen(false); }, [m]);
  useLucide();

  const V1 = typeof window !== 'undefined' && window.__V1;
  const lnk = (h) => route(h);

  const light = scrolled || open; // light bg = dark text/icons
  return (
    <React.Fragment>
    <LeadFormModal />
    <nav style={{
      position: 'fixed', top: 0, left: 0, right: 0, zIndex: 60,
      transition: 'background .3s, box-shadow .3s, border-color .3s',
      background: light ? 'rgba(255,255,255,.92)' : 'transparent',
      backdropFilter: light ? 'blur(14px)' : 'none',
      WebkitBackdropFilter: light ? 'blur(14px)' : 'none',
      borderBottom: '1px solid ' + (light && !open ? 'var(--border)' : 'transparent'),
    }}>
      <div className="wrap" style={{ height: 74, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <a href={lnk('index.html')}><img src={GO.A + (light ? 'logo.png' : 'logo-wit.png')} alt="GymOps" style={{ height: 28, width: 'auto', display: 'block' }} /></a>

        {!m && (
          <React.Fragment>
            <div style={{ display: 'flex', alignItems: 'center', gap: 34 }}>
              {GO.nav.map(l => {
                const active = l.href === current;
                const base = active ? 'var(--mint-deep)' : (light ? 'var(--fg2)' : 'rgba(255,255,255,.9)');
                return (
                  <a key={l.label} href={lnk(l.href)} style={{ fontSize: 15, fontWeight: active ? 700 : 500, color: active && !light ? 'var(--mint-light)' : base, transition: 'color .2s' }}
                     onMouseEnter={e => e.currentTarget.style.color = light ? 'var(--mint-deep)' : '#fff'}
                     onMouseLeave={e => e.currentTarget.style.color = active && !light ? 'var(--mint-light)' : base}>{l.label}</a>
                );
              })}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
              <a href={BOOKING_URL} onClick={openLeadFormClick} className="btn btn-primary" style={{ padding: '11px 20px', fontSize: 15 }}>Plan een demo</a>
            </div>
          </React.Fragment>
        )}

        {m && (
          <button className="hamburger" aria-label="Menu" onClick={() => setOpen(o => !o)}>
            <Icon data-lucide={open ? 'x' : 'menu'} style={{ color: light ? 'var(--ink)' : '#fff' }}></Icon>
          </button>
        )}
      </div>

      {m && open && (
        <div className="mobile-menu">
          {GO.nav.map(l => <a key={l.label} href={lnk(l.href)} onClick={() => setOpen(false)} style={l.href === current ? { color: 'var(--mint-deep)' } : undefined}>{l.label}</a>)}
          <a href={BOOKING_URL} onClick={(e) => { e.preventDefault(); setOpen(false); openLeadForm(); }} className="btn btn-primary" style={{ marginTop: 14, justifyContent: 'center' }}>Plan een demo</a>
        </div>
      )}
    </nav>
    </React.Fragment>
  );
}

/* ============================ CtaFooter.jsx ============================ */
/* Closing CTA banner + footer. noCta laat de banner weg (legal-pagina's). */
function CtaFooter({ noCta }) {
  useLucide();
  const m = useIsMobile();
  const C = GO.cta;
  const V1 = typeof window !== 'undefined' && window.__V1;
  const lnk = (h) => route(h);
  return (
    <React.Fragment>
      {/* CTA banner */}
      {!noCta && <section style={{ background: '#fff', padding: m ? '44px 0 96px' : '80px 0 96px' }}>
        <div className="wrap">
          <div data-reveal style={{ position: 'relative', overflow: 'hidden', background: 'var(--ink)', borderRadius: 28, padding: m ? '48px 24px' : '72px 48px', textAlign: 'center' }}>
            <div style={{ position: 'absolute', bottom: -160, left: '50%', transform: 'translateX(-50%)', width: 640, height: 400, borderRadius: '50%', background: 'radial-gradient(circle, rgba(16,185,129,.28), transparent 60%)', filter: 'blur(20px)', pointerEvents: 'none' }} />
            <h2 style={{ position: 'relative', fontSize: 'clamp(30px,3.6vw,48px)', fontWeight: 800, letterSpacing: '-.03em', color: '#fff', maxWidth: 680, margin: '0 auto' }}>{C.title}</h2>
            <p style={{ position: 'relative', fontSize: 18, color: 'rgba(255,255,255,.7)', marginTop: 18, maxWidth: 520, margin: '18px auto 0' }}>{C.sub}</p>
            <div style={{ position: 'relative', display: 'flex', flexWrap: 'wrap', gap: 14, justifyContent: 'center', marginTop: 34 }}>
              <a href={BOOKING_URL} onClick={openLeadFormClick} className="btn btn-primary">{C.primary}<Icon data-lucide="arrow-right"></Icon></a>
              {C.secondary && <a href={BOOKING_URL} onClick={openLeadFormClick} className="btn btn-outline-light">{C.secondary}</a>}
              {C.routekaart && <a href={C.routekaart.href} className="btn btn-outline-light">{C.routekaart.label}<Icon data-lucide="map"></Icon></a>}
            </div>
          </div>
        </div>
      </section>}

      {/* Footer */}
      <footer style={{ background: 'var(--ink)', color: '#fff', padding: '64px 0 40px' }}>
        <div className="wrap" style={{ display: 'grid', gridTemplateColumns: m ? '1fr 1fr' : '1.4fr 1fr 1fr 1fr', gap: m ? 30 : 40 }}>
          <div style={{ gridColumn: m ? '1 / -1' : 'auto' }}>
            <img src={GO.A + 'logo-wit.png'} alt="GymOps" style={{ height: 20, width: 'auto', marginBottom: 18 }} />
            <p style={{ fontSize: 14, lineHeight: 1.6, color: 'rgba(255,255,255,.55)', maxWidth: 280 }}>Het systeem waarmee je gym draait, ook zonder jou. Leads, leden en ex-leden op één plek, gebouwd door twee gym-eigenaren die het zelf doen.</p>
          </div>
          {[['Product', ['Leadopvolging', 'Ledenbehoud', 'Website', 'Prijzen']], ['Bedrijf', ['Over ons', 'Mentorschap', 'Demo plannen', 'Contact']], ['Volg ons', ['Instagram', 'Facebook']]].map(([h, items]) => (
            <div key={h}>
              <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: '.05em', textTransform: 'uppercase', color: 'rgba(255,255,255,.45)', marginBottom: 16 }}>{h}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                {items.map(it => { if (it === 'Demo plannen') return <a key={it} href={BOOKING_URL} onClick={openLeadFormClick} style={{ fontSize: 14.5, color: 'rgba(255,255,255,.75)' }}>{it}</a>; const h = lnk(({ 'Prijzen': 'prijzen.html', 'Over ons': 'over-ons.html', 'Mentorschap': 'mentorschap.html', 'Leadopvolging': 'leadopvolging.html', 'Ledenbehoud': 'ledenbehoud.html', 'Website': 'website.html', 'Contact': 'https://wa.me/31722340231', 'Instagram': 'https://www.instagram.com/gymops.nl/', 'Facebook': 'https://www.facebook.com/profile.php?id=61577473601721' })[it] || '#'); const ext = h.indexOf('http') === 0; return <a key={it} href={h} {...(ext ? { target: '_blank', rel: 'noopener noreferrer' } : {})} style={{ fontSize: 14.5, color: 'rgba(255,255,255,.75)' }}>{it}</a>; })}
              </div>
            </div>
          ))}
        </div>
        <div className="wrap" style={{ marginTop: 48, paddingTop: 24, borderTop: '1px solid rgba(255,255,255,.1)', display: 'flex', flexWrap: 'wrap', gap: '6px 12px', justifyContent: 'center', alignItems: 'center', textAlign: 'center', fontSize: 13, color: 'rgba(255,255,255,.4)' }}>
          <span>© 2026 GymOps BV</span>
          <span aria-hidden="true">·</span>
          <span>KVK-nummer 42079442</span>
          <span aria-hidden="true">·</span>
          <a href="mailto:contact@gymops.nl" style={{ color: 'inherit' }}>contact@gymops.nl</a>
          <span aria-hidden="true">·</span>
          <a href="tel:+31722340231" style={{ color: 'inherit' }}>072 234 0231</a>
          <span aria-hidden="true">·</span>
          <a href={lnk('privacy.html')} style={{ color: 'inherit' }}>Privacy</a>
        </div>
      </footer>
    </React.Fragment>
  );
}

/* ============================ Hero.jsx ============================ */
/* Hero — deep-black contrast block. Split-word headline, two CTAs,
   dashboard mockup floated right, trusted-by marquee at the base. */
function Hero() {
  useLucide();
  const m = useIsMobile();
  const h = GO.hero;
  return (
    <header style={{ position: 'relative', background: 'var(--ink)', color: '#fff', overflow: 'hidden', paddingTop: 74 }}>
      <HeaderBg />
      {/* faint mint radial glow */}
      <div style={{ position: 'absolute', top: -160, right: -120, width: 620, height: 620, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(16,185,129,.22), transparent 62%)', filter: 'blur(20px)', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', inset: 0, backgroundImage: 'radial-gradient(rgba(255,255,255,.05) 1px, transparent 1px)', backgroundSize: '26px 26px', pointerEvents: 'none', maskImage: 'linear-gradient(to bottom, #000, transparent 70%)', WebkitMaskImage: 'linear-gradient(to bottom, #000, transparent 70%)' }} />

      <div className="wrap" style={{ position: 'relative', paddingTop: m ? 44 : 92, paddingBottom: m ? 48 : 104, textAlign: 'center' }}>
        <div className="eyebrow eyebrow-dark" data-reveal style={{ marginBottom: m ? 16 : 22 }}>{h.eyebrow}</div>
        <SplitHeadline lines={h.headline} style={{ fontSize: 'clamp(36px, 8vw, 74px)', fontWeight: 800, letterSpacing: '-.035em', lineHeight: 1.03, color: '#fff', maxWidth: 940, margin: '0 auto' }} />
        <p data-reveal style={{ fontSize: m ? 17 : 20, lineHeight: 1.6, whiteSpace: 'pre-line', color: 'rgba(255,255,255,.72)', maxWidth: 600, margin: (m ? 20 : 28) + 'px auto 0', transitionDelay: '.15s' }}>{h.sub}</p>
        <div data-reveal style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: m ? 28 : 38, justifyContent: 'center', transitionDelay: '.25s' }}>
          <a href={BOOKING_URL} onClick={openLeadFormClick} className="btn btn-primary">{h.primary}<Icon data-lucide="arrow-right"></Icon></a>
          {h.secondary && <a href={BOOKING_URL} onClick={openLeadFormClick} className="btn btn-outline-light">{h.secondary}</a>}
          {h.routekaart && <a href={h.routekaart.href} className="btn btn-outline-light">{h.routekaart.label}<Icon data-lucide="map"></Icon></a>}
        </div>
      </div>

      {/* trusted-by marquee */}
      <div style={{ position: 'relative', borderTop: '1px solid rgba(255,255,255,.08)', padding: '26px 0 34px' }}>
        <div className="wrap"><p style={{ textAlign: 'center', fontSize: 12.5, fontWeight: 600, letterSpacing: '.04em', color: 'rgba(255,255,255,.45)', marginBottom: 22 }}>Vertrouwd door Nederlandse en Belgische gyms</p></div>
        <div className="marquee">
          <div className="marquee-track">
            {[...GO.trusted, ...GO.trusted].map((l, i) => (
              <a key={i} className="mq-item" href={l.url} target="_blank" rel="noopener noreferrer" title={l.name} aria-label={l.name}><img src={GO.A + l.src} alt={l.name} style={l.scale ? { transform: `scale(${l.scale})` } : undefined} /></a>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
}

/* ============================ PromiseCards.jsx ============================ */
/* PromiseSection — "Alles op één plek" section intro (heading + subheading)
   directly under the hero. The three promise cards were removed; the kop +
   subkop stay as the lead-in to the feature blocks below. */
function PromiseCards() {
  useReveal();
  const m = useIsMobile();
  return (
    <section className="section" style={{ background: '#fff', padding: m ? '54px 0 0' : '96px 0 0' }}>
      <div className="wrap">
        <div data-reveal style={{ textAlign: 'center', maxWidth: 820, margin: '0 auto' }}>
          <div className="eyebrow" style={{ marginBottom: 18 }}>Alles op één plek</div>
          <h2 style={{ fontSize: 'clamp(32px,4.6vw,56px)', fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1.04, color: 'var(--ink)' }}>Leadopvolging, ledenbehoud en team-aansturing</h2>
          <p style={{ fontSize: m ? 17 : 19, lineHeight: 1.6, color: 'var(--fg3)', maxWidth: 600, margin: '20px auto 0' }}>De drie processen waar het in jouw gym om draait, op één plek en volledig geautomatiseerd. Elke lead opgevolgd, elk lid gezien en elke taak voor je team geregeld. Werkt met en zonder SportBit. Hieronder leggen we elk van de drie uit.</p>
        </div>
        {/* connector: leidt het oog van de intro naar het eerste genummerde blok */}
        <div data-reveal style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: m ? 38 : 56 }}>
          <div style={{ width: 2, height: m ? 44 : 64, borderRadius: 2, background: 'linear-gradient(to bottom, var(--border), var(--mint))' }} />
          <div style={{ width: 9, height: 9, borderRadius: 999, background: 'var(--mint)', boxShadow: '0 0 0 4px var(--mint-tint)' }} />
        </div>
      </div>
    </section>
  );
}

/* ============================ HighlightRow.jsx ============================ */
/* HighlightRow — reusable home checkerboard: eyebrow + title + three items
   beside a graphic, with a "meer over …" link. Mirrors the LedenervaringHome
   layout so the lead / lid / team blocks read consistently.
   flip = graphic on the left; soft = light section background. */
function HighlightRow({ eyebrow, title, items, link, visual, flip, soft }) {
  useReveal();
  useLucide();
  const m = useIsMobile();
  const V1 = typeof window !== 'undefined' && window.__V1;
  const lnk = (h) => route(h);

  const vis = (
    <div data-reveal style={{ flex: 1, display: 'flex', justifyContent: 'center', minWidth: 0 }}>{visual}</div>
  );
  const text = (
    <div data-reveal style={{ flex: 1 }}>
      <div className="eyebrow" style={{ marginBottom: 16 }}>{eyebrow}</div>
      <h2 style={{ fontSize: 'clamp(26px,3.2vw,40px)', fontWeight: 800, letterSpacing: '-.025em', color: 'var(--ink)', maxWidth: 460 }}>{title}</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 22, marginTop: 32 }}>
        {items.map((it, i) => (
          <div key={i} style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
            <div className="icon-chip" style={{ width: 44, height: 44, borderRadius: 13, flexShrink: 0 }}><Icon data-lucide={it.icon} style={{ width: 20, height: 20, color: 'var(--mint-deep)' }}></Icon></div>
            <div>
              <h4 style={{ fontSize: 17, fontWeight: 700, color: 'var(--fg1)' }}>{it.title}</h4>
              <p style={{ fontSize: 14.5, lineHeight: 1.6, color: 'var(--fg3)', marginTop: 5, maxWidth: 420 }}>{it.body}</p>
            </div>
          </div>
        ))}
      </div>
      {link && <a href={lnk(link.href)} className="btn-ghost" style={{ marginTop: 28 }}>{link.label}<Icon data-lucide="arrow-right"></Icon></a>}
    </div>
  );

  return (
    <section className={'section' + (soft ? ' section-soft' : '')} style={{ padding: m ? '52px 0' : '88px 0' }}>
      <div className="wrap" style={{ display: 'flex', flexDirection: m ? 'column' : 'row', gap: m ? 40 : 80, alignItems: m ? 'stretch' : 'center' }}>
        {(!m && flip) ? <React.Fragment>{vis}{text}</React.Fragment> : <React.Fragment>{text}{vis}</React.Fragment>}
      </div>
    </section>
  );
}

/* ============================ LedenervaringHome.jsx ============================ */
/* Home "Ledenervaring" checkerboard section. Self-contained (no DetailBits /
   PageBits dependency) so the home page never needs the inner-page building
   blocks. Uses GO.leden copy: eyebrow + title + three items + handwritten card.
   Links through to the full ledenervaring.html detail page. */
function LedenervaringHome({ data } = {}) {
  useReveal();
  useLucide();
  const m = useIsMobile();
  const L = data || GO.leden;
  const V1 = typeof window !== 'undefined' && window.__V1;
  const lnk = (h) => route(h);

  // message split into visual lines so each writes sequentially (nowrap = no reflow)
  const msg = [
    { t: 'Hey Lisa,', s: 28, w: 600, c: 'var(--ink)', mt: 0, d: 0.35, du: 0.5 },
    { t: 'Wat ben jij goed bezig.', s: 21, w: 500, c: '#3a4150', mt: 12, d: 0.9, du: 0.55 },
    { t: 'Je werkt hard en het', s: 21, w: 500, c: '#3a4150', mt: 3, d: 1.5, du: 0.5 },
    { t: 'resultaat mag er zijn.', s: 21, w: 500, c: '#3a4150', mt: 3, d: 2.05, du: 0.5 },
    { t: 'Wij zijn trots op je!', s: 21, w: 500, c: '#3a4150', mt: 3, d: 2.6, du: 0.5 },
    { t: 'Team CF Zuidlaren', s: 20, w: 600, c: '#3a4150', mt: 18, d: 3.25, du: 0.5 },
  ];
  const address = ['Lisa de Boer', 'Stationsweg 7', '9471 AB  Zuidlaren'];

  const card = <div className="gfx-warm" style={{ display: 'contents' }}><Postcard /></div>;

  const head = (
    <div data-reveal style={{ maxWidth: 720, margin: '0 auto', textAlign: 'center' }}>
      <StepBadge num={2} />
      <div className="eyebrow" style={{ marginBottom: 16 }}>{L.eyebrow}</div>
      <h2 style={{ fontSize: 'clamp(26px,3.2vw,40px)', fontWeight: 800, letterSpacing: '-.025em', color: 'var(--ink)' }}>{L.title}</h2>
    </div>
  );

  const text = (
    <div data-reveal style={{ flex: 1 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
        {L.items.map((it, i) => (
          <div key={i} style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
            <div className="icon-chip" style={{ width: 44, height: 44, borderRadius: 13, flexShrink: 0 }}><Icon data-lucide={it.icon} style={{ width: 20, height: 20, color: 'var(--mint-deep)' }}></Icon></div>
            <div>
              <h4 style={{ fontSize: 17, fontWeight: 700, color: 'var(--fg1)' }}>{it.title}</h4>
              <p style={{ fontSize: 14.5, lineHeight: 1.6, color: 'var(--fg3)', marginTop: 5, maxWidth: 420 }}>{it.body}</p>
            </div>
          </div>
        ))}
      </div>
      <a href={lnk('ledenbehoud.html')} className="btn-soft" style={{ marginTop: 28 }}>meer over ledenbehoud<Icon data-lucide="arrow-right"></Icon></a>
    </div>
  );

  return (
    <section className="section section-soft" style={{ padding: m ? '52px 0' : '88px 0' }}>
      <div className="wrap">
        {head}
        <div style={{ display: 'flex', flexDirection: m ? 'column' : 'row', gap: m ? 40 : 80, alignItems: m ? 'stretch' : 'center', marginTop: m ? 40 : 56 }}>
          {m ? <React.Fragment>{text}{card}</React.Fragment> : <React.Fragment>{card}{text}</React.Fragment>}
        </div>
      </div>
    </section>
  );
}

/* ============================ LeadFlow.jsx ============================ */
/* LeadFlowStage — autoplaying "van aanvraag tot eerste appje" graphic for the
   home lead block. A laptop shows the CrossFit Zuidlaren website; the visitor
   taps "Gratis kennismaking", a form fills itself in and submits, then the phone
   beside it lights up with the WhatsApp coming in. Loops. Self-contained:
   own timeline (no GSAP), scales to its container, respects reduced motion. */

const STAGE_W = 580, STAGE_H = 452;

function LeadFlowStage({ step }) {
  const controlled = step != null;
  const reduce = (typeof window !== 'undefined') && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [phase, setPhase] = React.useState('site');   // site | form | confirm | chat
  const [vals, setVals] = React.useState({ name: '', phone: '', email: '' });
  const [active, setActive] = React.useState(null);    // field currently typing
  const [tap, setTap] = React.useState(null);          // 'cta' | 'submit'
  const [wa, setWa] = React.useState(0);               // whatsapp reveal step
  const wrapRef = React.useRef(null);
  const [scale, setScale] = React.useState(1);
  const [started, setStarted] = React.useState(false);

  React.useEffect(() => {
    const el = wrapRef.current; if (!el) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { setStarted(true); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // responsive fit
  React.useEffect(() => {
    const el = wrapRef.current; if (!el) return;
    const fit = () => {
      const big = (typeof window !== 'undefined' && window.innerWidth > 900) ? 1.12 : 1;
      setScale(Math.min(1.14, (el.clientWidth / STAGE_W) * big));
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // (re)draw lucide icons only when the visible screen changes (not per keystroke)
  React.useEffect(() => { if (window.lucide) window.lucide.createIcons(); }, [phase, wa]);

  // timeline
  React.useEffect(() => {
    if (controlled) {
      const PH = ['site', 'form', 'confirm', 'chat', 'call'];
      setPhase(PH[Math.max(0, Math.min(4, step))]);
      setVals(step >= 1 ? { name: 'Mark Janssen', phone: '06 12 34 56 78', email: 'mark.janssen@email.nl' } : { name: '', phone: '', email: '' });
      setActive(null); setTap(null); setWa(step >= 3 ? 3 : 0);
      return;
    }
    if (reduce) {
      setPhase('confirm');
      setVals({ name: 'Mark Janssen', phone: '06 12 34 56 78', email: 'mark.janssen@email.nl' });
      setWa(3);
      return;
    }
    if (!started) return;
    let alive = true; const timers = [];
    const wait = (ms) => new Promise(r => timers.push(setTimeout(r, ms)));
    const type = async (key, val) => {
      setActive(key);
      for (let i = 1; i <= val.length && alive; i++) {
        setVals(v => ({ ...v, [key]: val.slice(0, i) }));
        await wait(36);
      }
    };
    const run = async () => {
      while (alive) {
        setPhase('site'); setVals({ name: '', phone: '', email: '' }); setActive(null); setTap(null); setWa(0);
        await wait(1300);
        setTap('cta'); await wait(560); setTap(null);
        setPhase('form'); await wait(620);
        await type('name', 'Mark Janssen'); await wait(170);
        await type('phone', '06 12 34 56 78'); await wait(170);
        await type('email', 'mark.janssen@email.nl'); setActive(null); await wait(280);
        setTap('submit'); await wait(520); setTap(null);
        setPhase('confirm'); await wait(1000);
        setPhase('chat');
        await wait(300); setWa(1);
        await wait(280); setWa(2);
        await wait(360); setWa(3);
        await wait(2400);
        setPhase('call');
        await wait(3600);
      }
    };
    run();
    return () => { alive = false; timers.forEach(clearTimeout); };
  }, [started, step]);

  const formOpen = phase === 'form' || phase === 'confirm';

  /* ---- static website (memoised so typing re-renders don't touch it) ---- */
  const website = React.useMemo(() => <GymSiteDesktop cta="Gratis intake" />, []);

  const field = (label, key, req) => (
    <div style={{ marginBottom: 8 }}>
      <div style={{ fontSize: 9.5, fontWeight: 600, color: 'var(--fg3)', marginBottom: 3 }}>{label}{req ? ' *' : ''}</div>
      <div style={{ border: '1px solid ' + (active === key ? 'var(--mint)' : 'var(--border-strong)'), borderRadius: 7, padding: '6px 9px', height: 28, fontSize: 11.5, color: 'var(--fg1)', background: '#fff', display: 'flex', alignItems: 'center', whiteSpace: 'nowrap', overflow: 'hidden' }}>
        {vals[key]}
        {active === key && <span style={{ width: 1.5, height: 13, background: 'var(--mint)', marginLeft: 1, display: 'inline-block' }}></span>}
      </div>
    </div>
  );

  /* ---- whatsapp phone content (depends on wa) ---- */
  const chat = (
    <div style={{ position: 'absolute', inset: 0, background: '#ECEFF1', display: 'flex', flexDirection: 'column' }}>
      <div style={{ background: '#0b8f63', paddingTop: 4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 14px 3px', fontSize: 9.5, fontWeight: 700, color: '#fff' }}>
          <span>9:41</span>
          <span style={{ display: 'flex', gap: 4, alignItems: 'center', opacity: .9 }}>
            <Icon data-lucide="signal" style={{ width: 11, height: 11 }}></Icon>
            <Icon data-lucide="battery-full" style={{ width: 13, height: 13 }}></Icon>
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 13px 11px' }}>
          <Icon data-lucide="chevron-left" style={{ width: 17, height: 17, color: '#fff' }}></Icon>
          <div style={{ width: 28, height: 28, borderRadius: 999, background: 'rgba(255,255,255,.22)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon data-lucide="dumbbell" style={{ width: 14, height: 14, color: '#fff' }}></Icon>
          </div>
          <div><div style={{ color: '#fff', fontWeight: 700, fontSize: 12, whiteSpace: 'nowrap' }}>CrossFit Zuidlaren</div><div style={{ color: 'rgba(255,255,255,.7)', fontSize: 9 }}>via WhatsApp</div></div>
        </div>
      </div>
      <div style={{ flex: 1, padding: '12px 12px', display: 'flex', flexDirection: 'column', gap: 9 }}>
        <div style={{ background: 'var(--ink)', borderRadius: 11, padding: '9px 11px', display: 'flex', alignItems: 'flex-start', gap: 8, boxShadow: '0 8px 20px -10px rgba(10,10,15,.4)', opacity: wa >= 1 ? 1 : 0, transform: wa >= 1 ? 'translateY(0)' : 'translateY(8px)', transition: 'opacity .4s, transform .4s' }}>
          <div style={{ width: 22, height: 22, borderRadius: 6, background: 'rgba(52,211,153,.16)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Icon data-lucide="bell" style={{ width: 12, height: 12, color: 'var(--mint-light)' }}></Icon>
          </div>
          <div><div style={{ fontSize: 9, fontWeight: 700, color: 'var(--mint-light)', marginBottom: 2 }}>NIEUWE TAAK VOOR COACH SANNE</div><div style={{ fontSize: 10.5, color: '#fff', lineHeight: 1.3 }}>Bel Mark Janssen binnen 24u</div></div>
        </div>
        <div style={{ alignSelf: 'flex-end', maxWidth: '88%', background: '#D9FDD3', borderRadius: '13px 13px 4px 13px', padding: '9px 11px', opacity: wa >= 2 ? 1 : 0, transform: wa >= 2 ? 'translateY(0)' : 'translateY(10px)', transition: 'opacity .4s, transform .4s' }}>
          <p style={{ fontSize: 11, lineHeight: 1.4, color: '#0A0A0F' }}>Hi Mark! Bedankt voor je interesse in CrossFit Zuidlaren. Wanneer kom je langs voor een kennismaking?</p>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 3, marginTop: 3, fontSize: 8.5, color: '#557' }}>09:14 <Icon data-lucide="check-check" style={{ width: 11, height: 11, color: 'var(--mint-deep)' }}></Icon></div>
        </div>
        <div style={{ alignSelf: 'center', fontSize: 8.5, color: '#7A8691', background: 'rgba(255,255,255,.8)', padding: '4px 10px', borderRadius: 999, fontWeight: 600, opacity: wa >= 3 ? 1 : 0, transition: 'opacity .4s' }}>binnen 1 minuut na aanvraag</div>
      </div>
    </div>
  );

  const screenH = Math.round(500 * 0.5625);

  const call = (
    <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(160deg, #0e1f19, #0a0a0f)', display: 'flex', flexDirection: 'column', alignItems: 'center', color: '#fff', padding: '0 16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', padding: '8px 2px 0', fontSize: 9.5, fontWeight: 700 }}>
        <span>9:41</span>
        <span style={{ display: 'flex', gap: 4, opacity: .9 }}><Icon data-lucide="signal" style={{ width: 11, height: 11 }}></Icon><Icon data-lucide="battery-full" style={{ width: 13, height: 13 }}></Icon></span>
      </div>
      <div style={{ marginTop: 16, fontSize: 9, fontWeight: 800, letterSpacing: '.12em', color: 'var(--mint-light)' }}>BINNEN 1 MINUUT</div>
      <div style={{ marginTop: 22, width: 70, height: 70, borderRadius: 999, background: 'var(--mint)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 27, boxShadow: 'var(--shadow-mint)' }}>S</div>
      <div style={{ marginTop: 13, fontSize: 16, fontWeight: 800 }}>Coach Sanne</div>
      <div style={{ fontSize: 10.5, color: 'rgba(255,255,255,.6)', marginTop: 3, display: 'flex', alignItems: 'center', gap: 5 }}><Icon data-lucide="phone-call" style={{ width: 11, height: 11, color: 'var(--mint-light)' }}></Icon> belt je nu</div>
      <div style={{ marginTop: 18, background: 'rgba(255,255,255,.07)', border: '1px solid rgba(255,255,255,.12)', borderRadius: 13, padding: '11px 13px', fontSize: 11, lineHeight: 1.45, textAlign: 'center', color: 'rgba(255,255,255,.92)' }}>"Hey Mark! Ik zag dat je je gegevens hebt achtergelaten. Hoe kan ik je helpen?"</div>
      <div style={{ marginTop: 'auto', marginBottom: 24, display: 'flex', gap: 28 }}>
        <div style={{ width: 44, height: 44, borderRadius: 999, background: '#EF4444', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon data-lucide="phone-off" style={{ width: 19, height: 19, color: '#fff' }}></Icon></div>
        <div style={{ width: 44, height: 44, borderRadius: 999, background: '#25D366', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon data-lucide="phone" style={{ width: 19, height: 19, color: '#fff' }}></Icon></div>
      </div>
    </div>
  );

  return (
    <div data-reveal ref={wrapRef} className="gfx-warm" style={{ width: '100%', position: 'relative' }}>
      <div style={{ width: STAGE_W * scale, height: STAGE_H * scale, margin: '0 auto', position: 'relative' }}>
      <div style={{ width: STAGE_W, height: STAGE_H, position: 'absolute', top: 0, left: 0, transformOrigin: 'top left', transform: `scale(${scale})` }}>

        {/* laptop (shown alone first, larger) */}
        <div style={{ position: 'absolute', left: 40, top: 8, width: 500, zIndex: 1 }}>
          <div style={{ background: '#0A0A0F', borderRadius: '16px 16px 6px 6px', padding: 10, boxShadow: '0 40px 70px -32px rgba(10,10,15,.5), 0 0 0 1px rgba(255,255,255,.05)' }}>
            <div style={{ position: 'relative', width: '100%', height: screenH, borderRadius: 6, overflow: 'hidden', background: '#fff' }}>
              {website}
              {tap === 'cta' && <div style={{ position: 'absolute', left: 100, bottom: 80 }}><div className="lf-ripple"></div></div>}
              <div style={{ position: 'absolute', inset: 0, background: 'rgba(10,10,15,.5)', opacity: formOpen ? 1 : 0, transition: 'opacity .4s', pointerEvents: 'none' }}></div>
              <div style={{ position: 'absolute', left: '50%', top: '50%', transform: `translate(-50%,-50%) scale(${formOpen ? 1 : 0.94})`, opacity: formOpen ? 1 : 0, transition: 'opacity .4s, transform .4s', width: 250, background: '#fff', borderRadius: 13, padding: 16, boxShadow: '0 26px 60px -18px rgba(0,0,0,.55)' }}>
                {phase === 'confirm' ? (
                  <div style={{ textAlign: 'center', padding: '10px 0' }}>
                    <div style={{ width: 44, height: 44, borderRadius: 999, background: 'var(--mint-tint)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
                      <Icon data-lucide="check" style={{ width: 23, height: 23, color: 'var(--mint-deep)' }}></Icon>
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--ink)' }}>Bedankt Mark,</div>
                    <p style={{ fontSize: 11.5, color: 'var(--fg3)', marginTop: 4 }}>we nemen direct contact op.</p>
                  </div>
                ) : (
                  <React.Fragment>
                    <div style={{ fontSize: 14.5, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-.02em' }}>Plan je gratis kennismaking</div>
                    <p style={{ fontSize: 10, lineHeight: 1.4, color: 'var(--fg3)', margin: '5px 0 12px' }}>Vrijblijvend en in 20 minuten.</p>
                    {field('Volledige naam', 'name')}
                    {field('Telefoonnummer', 'phone', true)}
                    {field('E-mailadres', 'email', true)}
                    <div style={{ position: 'relative', marginTop: 4 }}>
                      <div style={{ background: 'var(--ink)', color: '#fff', fontSize: 12.5, fontWeight: 700, padding: '11px 0', borderRadius: 9, textAlign: 'center' }}>Aanvragen</div>
                      {tap === 'submit' && <div className="lf-ripple"></div>}
                    </div>
                  </React.Fragment>
                )}
              </div>
            </div>
          </div>
          {/* hinge */}
          <div style={{ width: 540, marginLeft: -20, height: 12, background: 'linear-gradient(#d4d7dd, #a9adb6)', borderRadius: '0 0 12px 12px', position: 'relative', boxShadow: '0 12px 22px -12px rgba(10,10,15,.5)' }}>
            <div style={{ position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)', width: 110, height: 6, background: '#9498a1', borderRadius: '0 0 7px 7px' }}></div>
          </div>
        </div>

        {/* connector — appears as the phone arrives */}
        <div className="lf-connector" style={{ position: 'absolute', left: 234, top: 2, zIndex: 4, display: 'flex', alignItems: 'center', gap: 6, background: 'var(--mint)', color: '#fff', borderRadius: 999, padding: '7px 14px', fontSize: 11.5, fontWeight: 800, opacity: (phase === 'chat' || phase === 'call') ? 1 : 0, transform: (phase === 'chat' || phase === 'call') ? 'translateY(0)' : 'translateY(6px)', transition: 'opacity .45s .15s, transform .45s .15s' }}>
          <Icon data-lucide="zap" style={{ width: 13, height: 13 }}></Icon> binnen 1 min
        </div>

        {/* phone — slides to the middle, in front of the laptop, for the appje + call */}
        <div style={{ position: 'absolute', left: 190, top: 34, zIndex: 3, opacity: (phase === 'chat' || phase === 'call') ? 1 : 0, transform: (phase === 'chat' || phase === 'call') ? 'translate(0,0) scale(1)' : 'translate(0,48px) scale(.82)', transition: 'opacity .5s cubic-bezier(.16,1,.3,1), transform .55s cubic-bezier(.16,1,.3,1)', pointerEvents: 'none' }}>
          <div className={phase === 'call' ? 'evt-ring' : ''} style={{ filter: 'drop-shadow(0 28px 46px rgba(10,10,15,.5))' }}>
            <Phone w={200}>{phase === 'call' ? call : chat}</Phone>
          </div>
        </div>

      </div>
      </div>
    </div>
  );
}


/* ============================ EventFlow.jsx ============================ */
/* EventFlowStage — autoplaying "Bring-a-Friend event" graphic for the home
   website block. A laptop shows the CrossFit Zuidlaren BFF-event page; a mouse
   cursor clicks "Meld je aan", a form fills itself in (naam + met welk lid),
   then the phone slides in with a WhatsApp ("wat tof dat je komt!") and a task
   is created for the coach. Loops. Self-contained; scales to its container. */

const EVT_W = 580, EVT_H = 452;

function EventFlowStage({ step }) {
  const controlled = step != null;
  const reduce = (typeof window !== 'undefined') && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [phase, setPhase] = React.useState('site');   // site | form | confirm | chat
  const [vals, setVals] = React.useState({ name: '', buddy: '' });
  const [active, setActive] = React.useState(null);
  const [tap, setTap] = React.useState(null);
  const [cursorOn, setCursorOn] = React.useState(false);
  const [wa, setWa] = React.useState(0);
  const wrapRef = React.useRef(null);
  const [scale, setScale] = React.useState(1);
  const [started, setStarted] = React.useState(false);

  React.useEffect(() => {
    const el = wrapRef.current; if (!el) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { setStarted(true); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  React.useEffect(() => {
    const el = wrapRef.current; if (!el) return;
    const fit = () => {
      const big = (typeof window !== 'undefined' && window.innerWidth > 900) ? 1.12 : 1;
      setScale(Math.min(1.14, (el.clientWidth / EVT_W) * big));
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, []);

  React.useEffect(() => { if (window.lucide) window.lucide.createIcons(); }, [phase, wa, cursorOn, tap]);

  React.useEffect(() => {
    if (controlled) {
      const PH = ['site', 'form', 'confirm', 'chat', 'call'];
      setPhase(PH[Math.max(0, Math.min(4, step))]);
      setVals(step >= 1 ? { name: 'Tom de Groot', buddy: 'Mark Janssen' } : { name: '', buddy: '' });
      setCursorOn(step >= 1); setActive(null); setTap(null); setWa(step >= 3 ? 3 : 0);
      return;
    }
    if (reduce) {
      setPhase('confirm'); setVals({ name: 'Tom de Groot', buddy: 'Mark Janssen' }); setWa(3);
      return;
    }
    if (!started) return;
    let alive = true; const timers = [];
    const wait = (ms) => new Promise(r => timers.push(setTimeout(r, ms)));
    const type = async (key, val) => {
      setActive(key);
      for (let i = 1; i <= val.length && alive; i++) { setVals(v => ({ ...v, [key]: val.slice(0, i) })); await wait(38); }
    };
    const run = async () => {
      while (alive) {
        setPhase('site'); setVals({ name: '', buddy: '' }); setActive(null); setTap(null); setCursorOn(false); setWa(0);
        await wait(800);
        setCursorOn(true); await wait(850);
        setTap('cta'); await wait(520); setTap(null);
        setPhase('form'); await wait(620);
        await type('name', 'Tom de Groot'); await wait(180);
        await type('buddy', 'Mark Janssen'); setActive(null); await wait(280);
        setTap('submit'); await wait(520); setTap(null);
        setPhase('confirm'); await wait(1000);
        setPhase('chat');
        await wait(300); setWa(1);
        await wait(300); setWa(2);
        await wait(360); setWa(3);
        await wait(2400);
        setPhase('call');
        await wait(3600);
      }
    };
    run();
    return () => { alive = false; timers.forEach(clearTimeout); };
  }, [started, step]);

  const formOpen = phase === 'form' || phase === 'confirm';

  const website = React.useMemo(() => (
    <img src={GO.A + 'site-event.png'} alt="CrossFit Zuidlaren event-pagina" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', background: '#191919', display: 'block' }} />
  ), []);

  const field = (label, key) => (
    <div style={{ marginBottom: 10 }}>
      <div style={{ fontSize: 9.5, fontWeight: 600, color: 'var(--fg3)', marginBottom: 3 }}>{label}</div>
      <div style={{ border: '1px solid ' + (active === key ? 'var(--mint)' : 'var(--border-strong)'), borderRadius: 7, padding: '6px 9px', height: 28, fontSize: 11.5, color: 'var(--fg1)', background: '#fff', display: 'flex', alignItems: 'center', whiteSpace: 'nowrap', overflow: 'hidden' }}>
        {vals[key]}
        {active === key && <span style={{ width: 1.5, height: 13, background: 'var(--mint)', marginLeft: 1, display: 'inline-block' }}></span>}
      </div>
    </div>
  );

  const chat = (
    <div style={{ position: 'absolute', inset: 0, background: '#ECEFF1', display: 'flex', flexDirection: 'column' }}>
      <div style={{ background: '#0b8f63', paddingTop: 4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 14px 3px', fontSize: 9.5, fontWeight: 700, color: '#fff' }}>
          <span>9:41</span>
          <span style={{ display: 'flex', gap: 4, alignItems: 'center', opacity: .9 }}>
            <Icon data-lucide="signal" style={{ width: 11, height: 11 }}></Icon>
            <Icon data-lucide="battery-full" style={{ width: 13, height: 13 }}></Icon>
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 13px 11px' }}>
          <Icon data-lucide="chevron-left" style={{ width: 17, height: 17, color: '#fff' }}></Icon>
          <div style={{ width: 28, height: 28, borderRadius: 999, background: 'rgba(255,255,255,.22)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon data-lucide="dumbbell" style={{ width: 14, height: 14, color: '#fff' }}></Icon>
          </div>
          <div><div style={{ color: '#fff', fontWeight: 700, fontSize: 12, whiteSpace: 'nowrap' }}>CrossFit Zuidlaren</div><div style={{ color: 'rgba(255,255,255,.7)', fontSize: 9 }}>via WhatsApp</div></div>
        </div>
      </div>
      <div style={{ flex: 1, padding: '12px 12px', display: 'flex', flexDirection: 'column', gap: 9 }}>
        <div style={{ background: 'var(--ink)', borderRadius: 11, padding: '9px 11px', display: 'flex', alignItems: 'flex-start', gap: 8, boxShadow: '0 8px 20px -10px rgba(10,10,15,.4)', opacity: wa >= 1 ? 1 : 0, transform: wa >= 1 ? 'translateY(0)' : 'translateY(8px)', transition: 'opacity .4s, transform .4s' }}>
          <div style={{ width: 22, height: 22, borderRadius: 6, background: 'rgba(52,211,153,.16)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Icon data-lucide="bell" style={{ width: 12, height: 12, color: 'var(--mint-light)' }}></Icon>
          </div>
          <div><div style={{ fontSize: 9, fontWeight: 700, color: 'var(--mint-light)', marginBottom: 2 }}>NIEUWE TAAK VOOR COACH SANNE</div><div style={{ fontSize: 10.5, color: '#fff', lineHeight: 1.3 }}>Bel Tom even · komt met Mark</div></div>
        </div>
        <div style={{ alignSelf: 'flex-end', maxWidth: '90%', background: '#D9FDD3', borderRadius: '13px 13px 4px 13px', padding: '9px 11px', opacity: wa >= 2 ? 1 : 0, transform: wa >= 2 ? 'translateY(0)' : 'translateY(10px)', transition: 'opacity .4s, transform .4s' }}>
          <p style={{ fontSize: 11, lineHeight: 1.4, color: '#0A0A0F' }}>Hey Tom! Wat tof dat je naar ons Bring-a-Friend Event komt. Tot zaterdag in de gym!</p>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 3, marginTop: 3, fontSize: 8.5, color: '#557' }}>09:14 <Icon data-lucide="check-check" style={{ width: 11, height: 11, color: 'var(--mint-deep)' }}></Icon></div>
        </div>
        <div style={{ alignSelf: 'center', fontSize: 8.5, color: '#7A8691', background: 'rgba(255,255,255,.8)', padding: '4px 10px', borderRadius: 999, fontWeight: 600, opacity: wa >= 3 ? 1 : 0, transition: 'opacity .4s' }}>automatisch verstuurd na aanmelding</div>
      </div>
    </div>
  );

  const screenH = Math.round(500 * 0.5625);

  const call = (
    <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(160deg, #0e1f19, #0a0a0f)', display: 'flex', flexDirection: 'column', alignItems: 'center', color: '#fff', padding: '0 16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', padding: '8px 2px 0', fontSize: 9.5, fontWeight: 700 }}>
        <span>9:41</span>
        <span style={{ display: 'flex', gap: 4, opacity: .9 }}><Icon data-lucide="signal" style={{ width: 11, height: 11 }}></Icon><Icon data-lucide="battery-full" style={{ width: 13, height: 13 }}></Icon></span>
      </div>
      <div style={{ marginTop: 16, fontSize: 9, fontWeight: 800, letterSpacing: '.12em', color: 'var(--mint-light)' }}>1 DAG NA HET EVENT</div>
      <div style={{ marginTop: 22, width: 70, height: 70, borderRadius: 999, background: 'var(--mint)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 27, boxShadow: 'var(--shadow-mint)' }}>S</div>
      <div style={{ marginTop: 13, fontSize: 16, fontWeight: 800 }}>Coach Sanne</div>
      <div style={{ fontSize: 10.5, color: 'rgba(255,255,255,.6)', marginTop: 3, display: 'flex', alignItems: 'center', gap: 5 }}><Icon data-lucide="phone-call" style={{ width: 11, height: 11, color: 'var(--mint-light)' }}></Icon> belt je nu</div>
      <div style={{ marginTop: 18, background: 'rgba(255,255,255,.07)', border: '1px solid rgba(255,255,255,.12)', borderRadius: 13, padding: '11px 13px', fontSize: 11, lineHeight: 1.45, textAlign: 'center', color: 'rgba(255,255,255,.92)' }}>"Hey Tom! Wat vond je van het event? Zin om eens langs te komen voor een kennismaking?"</div>
      <div style={{ marginTop: 'auto', marginBottom: 24, display: 'flex', gap: 28 }}>
        <div style={{ width: 44, height: 44, borderRadius: 999, background: '#EF4444', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon data-lucide="phone-off" style={{ width: 19, height: 19, color: '#fff' }}></Icon></div>
        <div style={{ width: 44, height: 44, borderRadius: 999, background: '#25D366', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon data-lucide="phone" style={{ width: 19, height: 19, color: '#fff' }}></Icon></div>
      </div>
    </div>
  );

  return (
    <div data-reveal ref={wrapRef} className="gfx-warm" style={{ width: '100%', position: 'relative' }}>
      <div style={{ width: EVT_W * scale, height: EVT_H * scale, margin: '0 auto', position: 'relative' }}>
      <div style={{ width: EVT_W, height: EVT_H, position: 'absolute', top: 0, left: 0, transformOrigin: 'top left', transform: `scale(${scale})` }}>

        {/* laptop */}
        <div style={{ position: 'absolute', left: 40, top: 8, width: 500, zIndex: 1 }}>
          <div style={{ background: '#0A0A0F', borderRadius: '16px 16px 6px 6px', padding: 10, boxShadow: '0 40px 70px -32px rgba(10,10,15,.5), 0 0 0 1px rgba(255,255,255,.05)' }}>
            <div style={{ position: 'relative', width: '100%', height: screenH, borderRadius: 6, overflow: 'hidden', background: '#fff' }}>
              {website}
              {/* mouse cursor */}
              <div style={{ position: 'absolute', left: 96, top: 214, zIndex: 6, transform: cursorOn ? 'translate(0,0)' : 'translate(78px,52px)', opacity: phase === 'site' ? 1 : 0, transition: 'transform .6s cubic-bezier(.16,1,.3,1), opacity .3s', pointerEvents: 'none' }}>
                <Icon data-lucide="mouse-pointer-2" style={{ width: 24, height: 24, color: '#fff', display: 'block', filter: 'drop-shadow(0 2px 5px rgba(0,0,0,.5))', transform: tap === 'cta' ? 'scale(.8)' : 'scale(1)', transition: 'transform .12s' }}></Icon>
              </div>
              {tap === 'cta' && <div style={{ position: 'absolute', left: 92, top: 214 }}><div className="lf-ripple"></div></div>}
              <div style={{ position: 'absolute', inset: 0, background: 'rgba(10,10,15,.5)', opacity: formOpen ? 1 : 0, transition: 'opacity .4s', pointerEvents: 'none' }}></div>
              <div style={{ position: 'absolute', left: '50%', top: '50%', transform: `translate(-50%,-50%) scale(${formOpen ? 1 : 0.94})`, opacity: formOpen ? 1 : 0, transition: 'opacity .4s, transform .4s', width: 256, background: '#fff', borderRadius: 13, padding: 16, boxShadow: '0 26px 60px -18px rgba(0,0,0,.55)' }}>
                {phase === 'confirm' ? (
                  <div style={{ textAlign: 'center', padding: '10px 0' }}>
                    <div style={{ width: 44, height: 44, borderRadius: 999, background: 'var(--mint-tint)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
                      <Icon data-lucide="party-popper" style={{ width: 22, height: 22, color: 'var(--mint-deep)' }}></Icon>
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--ink)' }}>Tot 14 juni, Tom!</div>
                    <p style={{ fontSize: 11.5, color: 'var(--fg3)', marginTop: 4 }}>Jij en Mark staan op de lijst.</p>
                  </div>
                ) : (
                  <React.Fragment>
                    <div style={{ fontSize: 14.5, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-.02em' }}>Meld je aan voor het BFF Event</div>
                    <p style={{ fontSize: 10, lineHeight: 1.4, color: 'var(--fg3)', margin: '5px 0 12px' }}>Zaterdag 14 juni · 10:00. Gratis.</p>
                    {field('Jouw naam', 'name')}
                    {field('Met welk lid kom je mee?', 'buddy')}
                    <div style={{ position: 'relative', marginTop: 4 }}>
                      <div style={{ background: 'var(--ink)', color: '#fff', fontSize: 12.5, fontWeight: 700, padding: '11px 0', borderRadius: 9, textAlign: 'center' }}>Aanmelden</div>
                      {tap === 'submit' && <div className="lf-ripple"></div>}
                    </div>
                  </React.Fragment>
                )}
              </div>
            </div>
          </div>
          <div style={{ width: 540, marginLeft: -20, height: 12, background: 'linear-gradient(#d4d7dd, #a9adb6)', borderRadius: '0 0 12px 12px', position: 'relative', boxShadow: '0 12px 22px -12px rgba(10,10,15,.5)' }}>
            <div style={{ position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)', width: 110, height: 6, background: '#9498a1', borderRadius: '0 0 7px 7px' }}></div>
          </div>
        </div>

        {/* connector */}
        <div className="lf-connector" style={{ position: 'absolute', left: 234, top: 2, zIndex: 4, display: 'flex', alignItems: 'center', gap: 6, background: 'var(--mint)', color: '#fff', borderRadius: 999, padding: '7px 14px', fontSize: 11.5, fontWeight: 800, opacity: (phase === 'chat' || phase === 'call') ? 1 : 0, transform: (phase === 'chat' || phase === 'call') ? 'translateY(0)' : 'translateY(6px)', transition: 'opacity .45s .15s, transform .45s .15s' }}>
          <Icon data-lucide="zap" style={{ width: 13, height: 13 }}></Icon> direct opgevolgd
        </div>

        {/* phone — slides to the middle, in front of the laptop, for the appje + call */}
        <div style={{ position: 'absolute', left: 190, top: 34, zIndex: 3, opacity: (phase === 'chat' || phase === 'call') ? 1 : 0, transform: (phase === 'chat' || phase === 'call') ? 'translate(0,0) scale(1)' : 'translate(0,48px) scale(.82)', transition: 'opacity .5s cubic-bezier(.16,1,.3,1), transform .55s cubic-bezier(.16,1,.3,1)', pointerEvents: 'none' }}>
          <div className={phase === 'call' ? 'evt-ring' : ''} style={{ filter: 'drop-shadow(0 28px 46px rgba(10,10,15,.5))' }}>
            <Phone w={200}>{phase === 'call' ? call : chat}</Phone>
          </div>
        </div>

      </div>
      </div>
    </div>
  );
}


/* ============================ PlatformStrip.jsx ============================ */
/* PlatformStrip — dark emphasis band on home: GymOps draait op je laptop
   (volledig dashboard) én als app op de telefoon van je team. Reuses the
   Dashboard + Phone/StaffScreen mockups in one scaled device cluster. */
const PLAT_W = 640, PLAT_H = 420;

function DeviceCluster() {
  const wrapRef = React.useRef(null);
  const [scale, setScale] = React.useState(1);
  React.useEffect(() => {
    const el = wrapRef.current; if (!el) return;
    const fit = () => setScale(Math.min(1, el.clientWidth / PLAT_W));
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={wrapRef} className="gfx-warm" style={{ width: '100%', position: 'relative' }}>
      <div style={{ width: PLAT_W * scale, height: PLAT_H * scale, margin: '0 auto', position: 'relative' }}>
        <div style={{ width: PLAT_W, height: PLAT_H, position: 'absolute', top: 0, left: 0, transformOrigin: 'top left', transform: `scale(${scale})` }}>
          {/* laptop */}
          <div style={{ position: 'absolute', left: 0, top: 8, width: 540, zIndex: 1 }}>
            <div style={{ background: '#0A0A0F', borderRadius: '14px 14px 5px 5px', padding: 10, boxShadow: '0 40px 80px -34px rgba(0,0,0,.6), 0 0 0 1px rgba(255,255,255,.06)' }}>
              <div style={{ width: '100%', height: 332, borderRadius: 5, overflow: 'hidden', background: 'var(--bg-soft)' }}>
                <Dashboard scale={0.928} variant="tasks" />
              </div>
            </div>
            <div style={{ height: 7, background: 'linear-gradient(#1a1a1f,#0A0A0F)', borderRadius: '0 0 9px 9px', margin: '0 auto', width: '64%' }}></div>
          </div>
          {/* phone */}
          <div style={{ position: 'absolute', right: 0, bottom: 0, zIndex: 2 }}>
            <Phone w={196}><StaffScreen tasks={GO.product.memberTasks} /></Phone>
          </div>
        </div>
      </div>
    </div>
  );
}

function PlatformStrip() {
  useLucide();
  const m = useIsMobile();
  const points = [
    { icon: 'monitor', title: 'Beheer alles op je laptop', body: 'Het volledige GymOps-dashboard in je browser. Leads, gesprekken, kalenders en cijfers, op elk scherm. Niets om te installeren.' },
    { icon: 'smartphone', title: 'Je team werkt in de app', body: 'Coaches pakken hun taken op via de GymOps-app op de telefoon. Een melding binnen, in één tik afgehandeld, waar ze ook zijn.' },
  ];
  return (
    <section className="section section-dark" style={{ padding: m ? '56px 0' : '92px 0' }}>
      <div className="wrap" style={{ display: 'flex', flexDirection: m ? 'column' : 'row', gap: m ? 40 : 64, alignItems: 'center' }}>
        <div data-reveal style={{ flex: 1, minWidth: 0 }}>
          <div className="eyebrow" style={{ marginBottom: 16 }}>Overal bij de hand</div>
          <h2 style={{ fontSize: 'clamp(26px,3.4vw,42px)', fontWeight: 800, letterSpacing: '-.025em', color: '#fff', lineHeight: 1.06 }}>Op je laptop én in je broekzak.</h2>
          <p style={{ fontSize: m ? 16 : 18, lineHeight: 1.6, color: 'rgba(255,255,255,.65)', marginTop: 16, maxWidth: 460 }}>GymOps draait volledig in je browser op de pc, en als eigen app op de telefoon van je team. Eén systeem, overal bij de hand.</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22, marginTop: 30 }}>
            {points.map((p, i) => (
              <div key={i} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                <div style={{ width: 42, height: 42, borderRadius: 12, background: 'rgba(52,211,153,.14)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Icon data-lucide={p.icon} style={{ width: 20, height: 20, color: 'var(--mint-light)' }}></Icon>
                </div>
                <div>
                  <h4 style={{ fontSize: 17, fontWeight: 700, color: '#fff' }}>{p.title}</h4>
                  <p style={{ fontSize: 14.5, lineHeight: 1.6, color: 'rgba(255,255,255,.6)', marginTop: 5 }}>{p.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div data-reveal style={{ flex: 1, minWidth: 0, width: '100%' }}>
          <DeviceCluster />
        </div>
      </div>
    </section>
  );
}

/* ============================ Integrations.jsx ============================ */
/* Integrations — primary partners highlighted, secondary logo grid,
   and the Leadcapture → Kennismaking → Welkomstflow → Reviews flow strip. */
function Integrations() {
  useLucide();
  const m = useIsMobile();
  const I = GO.integrations;
  return (
    <section className="section" style={{ padding: '50px 0 104px' }}>
      <div className="wrap" style={{ textAlign: 'center', marginBottom: 52 }}>
        <div className="eyebrow" data-reveal style={{ marginBottom: 16 }}>{I.eyebrow}</div>
        <h2 data-reveal style={{ fontSize: 'clamp(28px,3.4vw,44px)', fontWeight: 800, letterSpacing: '-.025em', color: 'var(--ink)', maxWidth: 720, margin: '0 auto' }}>{I.title}</h2>
      </div>

      {/* primary partners */}
      <div className="wrap" data-reveal-stagger style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : '1fr 1fr', gap: m ? 14 : 20, maxWidth: 760, marginBottom: 22 }}>
        {I.primary.map((p, i) => (
          <div key={i} className="card" style={{ display: 'flex', alignItems: 'center', gap: 16, padding: 20, transitionDelay: (i * 0.08) + 's' }}>
            <div style={{ width: 56, height: 56, borderRadius: 14, background: '#fff', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 9, flexShrink: 0 }}>
              <img src={GO.A + p.src} alt={p.name} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
            </div>
            <div>
              <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--ink)' }}>{p.name}</div>
              <div style={{ fontSize: 13.5, color: 'var(--fg3)', marginTop: 2 }}>{p.desc}</div>
            </div>
            <div style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 700, color: 'var(--mint-deep)', background: 'var(--mint-tint)', padding: '5px 11px', borderRadius: 999 }}>Primair</div>
          </div>
        ))}
      </div>

      {/* secondary grid */}
      <div className="wrap" data-reveal style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12, maxWidth: 760 }}>
        {I.secondary.map((s, i) => (
          <div key={i} title={s.name} style={{ width: 60, height: 60, borderRadius: 14, background: '#fff', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 11 }}>
            <img src={GO.A + s.src} alt={s.name} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          </div>
        ))}
      </div>
    </section>
  );
}

/* ============================ Testimonials.jsx ============================ */
/* Testimonials — masonry-style wall on a soft band. */
function Testimonials() {
  useLucide();
  const m = useIsMobile();
  const tab = useIsMobile(1080);
  return (
    <section className="section section-soft">
      <div className="wrap" style={{ textAlign: 'center', marginBottom: 50 }}>
        <div className="eyebrow" data-reveal style={{ marginBottom: 16 }}>Klanten</div>
        <h2 data-reveal style={{ fontSize: 'clamp(28px,3.4vw,44px)', fontWeight: 800, letterSpacing: '-.025em', color: 'var(--ink)', maxWidth: 700, margin: '0 auto' }}>
          Gebouwd voor en door gym-owners. Hier is wat ze zeggen.
        </h2>
      </div>
      <div className="wrap" data-reveal-stagger style={{ columnCount: m ? 1 : (tab ? 2 : 3), columnGap: 20, maxWidth: 1080 }}>
        {GO.testimonials.map((t, i) => (
          <div key={i} className="card" style={{ breakInside: 'avoid', marginBottom: 20, padding: 24 }}>
            {t.metric && <div style={{ display: 'inline-block', fontSize: 13, fontWeight: 800, color: 'var(--mint-deep)', background: 'var(--mint-tint)', padding: '5px 12px', borderRadius: 999, marginBottom: 14 }}>{t.metric}</div>}
            <p style={{ fontSize: 16, lineHeight: 1.5, fontWeight: 500, color: 'var(--fg1)', letterSpacing: '-.01em' }}>{t.quote}</p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 11, marginTop: 18 }}>
              <div style={{ width: 38, height: 38, borderRadius: 999, background: 'var(--ink)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 13.5 }}>{t.initials}</div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink)' }}>{t.name}</div>
                <div style={{ fontSize: 13, color: 'var(--fg3)' }}>{t.company}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ============================ Leadopvolging.jsx ============================ */
/* Leadopvolging — feature detail page. Recreated from app/leadopvolging
   in the V2 white/black/mint style: hero, 22%->61% conversion band,
   alternating feature rows with mockups, and an "en verder" grid. */
function Leadopvolging() {
  useReveal();
  useLucide();
  return (
    <React.Fragment>
      <PageHero eyebrow="GymOps · Leadopvolging" title="Verander je leads" accent="in leden"
        sub="Snelheid, persoonlijk contact en consistentie. Op alle kanalen waar je leads binnenkomen, en op elk moment in de reis naar abonnement."
        cta={{ primary: 'Plan een demo' }} />

      {/* GEPARKEERD — lead scroll-story tijdelijk van de site af.
          Terugzetten? Vervang deze comment door:  <PinnedPhoneStory /> */}

      <FeatureRow icon="inbox" flip soft title="Leads vanuit elk kanaal automatisch binnen"
        body={'Website-formulier, Meta Ads, QR-codes in je gym, een DM op Instagram. Alles komt automatisch in GymOps binnen, gekoppeld aan dezelfde lead. Geen handmatig overtypen, niets dat verloren gaat tussen kanalen door.'}
        visual={<ChannelsMock />} />

      <FeatureRow icon="layout-dashboard" title="Een dashboard waar je elke lead in beeld hebt"
        body={'Open GymOps en je ziet in één oogopslag wie er nieuw binnenkwam, wie wacht op een kennismaking en wie nog opvolging nodig heeft. Per lead het kanaal, de status en het laatste contactmoment.'}
        visual={<Phone w={258}><DashboardScreen /></Phone>} />

      <FeatureRow icon="user-check" flip soft title="Persoonlijk contact blijft bij jouw coach"
        body={'Automatisering doet het werk, jouw coach maakt het persoonlijk. Bij elke nieuwe lead komt direct een taak binnen bij de juiste coach: bel of app deze persoon even op.'}
        visual={<Phone w={258}><StaffScreen /></Phone>} />

      <FeatureRow icon="calendar-check" title="Direct een kennismaking boeken zonder heen-en-weer"
        body={'Leads krijgen een persoonlijke link naar de beschikbaarheid van jou en je coaches en kiezen zelf een slot. Geen mailtjes over en weer, geen dubbele afspraken, geen lege agenda\u2019s.'}
        visual={<SlotsMock />} />

      <FeatureRow icon="repeat" flip soft title="Persistente opvolging tot er reactie is"
        body={'Krijg je iemand niet meteen te pakken? Dan stopt GymOps niet bij één poging. Opvolgberichten in een natuurlijk ritme, op het juiste tijdstip van de dag. Nooit spammerig, wel net genoeg om bovenop de stapel te blijven.'}
        visual={<FollowupMock />} />

      <WebsiteTeaser />

      <MiniGrid eyebrow="En verder" title="Alles wat opvolging compleet maakt." items={[
        { icon: 'bell', title: 'Show-rate omhoog met reminders', body: 'Reminders via WhatsApp en e-mail tot je lead daadwerkelijk in je gym staat. Minder no-shows.' },
        { icon: 'tag', title: 'Jouw branding, niet die van GymOps', body: 'Elke mail, WhatsApp en agenda-uitnodiging komt uit jouw gym. Met jouw logo, toon en kleuren.' },
        { icon: 'trending-up', title: 'Na de kennismaking gaat het door', body: 'GymOps begeleidt de lead na de kennismaking richting een besluit en start automatisch de welkomstflow.' },
        { icon: 'rotate-ccw', title: 'Verloren leads opnieuw in beeld', body: 'Niet elke lead is meteen klaar. GymOps brengt ze later weer in beeld met een passend bericht.' },
        { icon: 'pen-line', title: 'Handgeschreven kaarten', body: 'Stuur met één klik een kaart met persoonlijke tekst naar een ex-lid of koude lead. Fysiek en onverwacht.' },
        { icon: 'message-circle', title: 'WhatsApp én e-mail', body: 'Mensen reageren niet altijd op een mail, maar wel op WhatsApp. Of andersom. GymOps stuurt beide.' },
      ]} />
    </React.Fragment>
  );
}

/* ============================ Ledenervaring.jsx ============================ */
/* Ledenervaring — feature detail page. Recreated from app/ledenervaring in
   the V2 style: hero, alternating feature rows (milestone, handwritten card,
   reviews, welcome flow) with mockups, and an "en verder" grid. */
function Ledenervaring() {
  useReveal();
  useLucide();
  return (
    <React.Fragment>
      <PageHero eyebrow="GymOps · Ledenbehoud" title="Leden die zich gezien voelen," accent="blijven langer"
        sub="GymOps helpt je team om leden op het juiste moment aandacht te geven, ook zonder koppeling met een reserveringssysteem. Met de directe SportBit-koppeling krijg je extra inzicht in reserveringen en bezoeken."
        cta={{ primary: 'Plan een demo' }} />

      <FeatureRow icon="party-popper" title="Vier elke mijlpaal, samen met je leden"
        body={'De 100ste les, een verjaardag, een nieuwe PR. GymOps signaleert het moment via de SportBit-koppeling, zodat jij het kunt vieren waar iedereen bij is.\n\nDie kleine vieringen bepalen de sfeer in je gym. Ze maken je community zichtbaar en geven je gym een eigen identiteit waar leden bij willen horen.'}
        visual={<Phone w={258}><MilestoneScreen /></Phone>} />

      <FeatureRow icon="heart-pulse" flip soft title="Zie direct wie dreigt af te haken"
        body={'Met de SportBit-koppeling houdt GymOps bij wie er traint en wie wegblijft. Komt een vast lid ineens twee weken niet? Dan krijg je een seintje en staat er meteen een taak klaar bij de juiste coach.\n\nGebruik je een ander reserveringssysteem? Dan bekijken we op aanvraag hoe we de benodigde gegevens kunnen gebruiken. Ook zonder koppeling kun je met GymOps werken aan persoonlijke aandacht en opvolging.'}
        visual={<Phone w={258}><ContactScreen /></Phone>} />

      <section className="section">
        <div className="wrap">
          <SectionHead eyebrow="Ledeninzicht" title="Grip op wie actief is en wie wegzakt" sub="In één pijplijn zie je precies wie er hoelang niet geweest is, van net afwezig tot lang weg. Zo grijp je in vóórdat iemand opzegt, in plaats van erachter te komen als het al te laat is." max={680} />
          <div data-reveal style={{ marginTop: 48 }}>
            <AbsenceBoard />
          </div>
        </div>
      </section>


      <FeatureRow icon="pen-line" flip soft title="Handgeschreven kaarten in 15 seconden"
        body={'Via ons systeem stuur je een handgeschreven kaart met persoonlijke tekst binnen 15 seconden, via de mobiele app of vanachter je laptop.\n\nLeden waarderen zo’n onverwachte kaart enorm en delen hem vaak trots op social media, gratis zichtbaarheid voor je gym.\n\nHeeft iemand al lang geen kaartje gehad? Dan herinnert GymOps je daaraan.'}
        visual={<Postcard />} />

      <FeatureRow icon="star" title="Google reviews op het juiste moment"
        body={'Tevreden leden willen vaak best een review achterlaten, maar denken er zelf niet aan. GymOps vraagt het automatisch op piekmomenten: na een mijlpaal, na een PR, na een goede les. De meeste GymOps gyms staan al op 250+ reviews.'}
        visual={<ReviewMock />} />

      <LisaCirkel />

      <MiniGrid eyebrow="En verder" title="Alles voor ledenbehoud, geregeld." items={[
        { icon: 'sparkles', title: 'Welkomstflow voor nieuwe leden', body: 'De eerste weken zijn cruciaal. GymOps stuurt berichten op de juiste momenten en zet taken klaar voor je coach.' },
        { icon: 'mail', title: 'Branded, geen leverancier-template', body: 'Mails, kaarten en agenda-uitnodigingen komen uit jouw gym, niet uit een GymOps-template.' },
        { icon: 'message-circle-heart', title: 'Tevredenheid op het juiste moment peilen', body: 'Vraag automatisch om feedback na een les of mijlpaal. Zo weet je hoe leden het ervaren en kun je op tijd bijsturen.' },
        { icon: 'calendar-check', title: 'Slim afspraken plannen', body: 'Leden zien alleen tijden die jullie het best uitkomen. Scheelt uren per week aan mailtjes.' },
        { icon: 'bell', title: 'Show-rate omhoog met reminders', body: 'Reminders via WhatsApp en e-mail tot iemand in je gym staat. Niet te veel, net genoeg.' },
        { icon: 'rotate-ccw', title: 'Ex-leden terughalen', body: 'Kant-en-klare reactivatie-flows op een toon die past bij jouw gym. Een uitnodiging, geen spam.' },
      ]} />
    </React.Fragment>
  );
}

/* ============================ TeamAansturing.jsx ============================ */
/* Team-aansturing — feature detail page (no V1 source route; built from the
   "Geen taak vergeten" pillar copy). Hero, feature rows with the task /
   contact mockups, and an "en verder" grid. */
function TeamAansturing() {
  useReveal();
  useLucide();
  return (
    <React.Fragment>
      <PageHero eyebrow="GymOps · Team-aansturing" title="Geen taak meer" accent="vergeten"
        sub="Elke taak gaat automatisch naar de juiste coach. Niet opgepakt blijft staan, en bij uitval neemt een collega in één klik over. Jij houdt overzicht."
        cta={{ primary: 'Plan een demo' }} />

      <FeatureRow icon="clock" flip soft title="Niet opgepakt vandaag? Dan blijft de taak staan"
        body={'Te druk geweest? Een taak verdwijnt niet. Hij blijft openstaan en komt morgen weer onder de aandacht, tot hij is afgehandeld. Zo glipt er niemand stilletjes tussendoor.'}
        visual={<Phone w={258}><ContactScreen /></Phone>} />

      <FeatureRow icon="users" title="Valt iemand uit? Een collega neemt over in één klik"
        body={'Gaat een coach op vakantie of valt iemand ziek uit? Openstaande taken neem je in één klik over naar een collega. Het werk loopt door, ook als de bezetting verandert.'}
        visual={<ReassignMock />} />

      <FeatureRow icon="layout-dashboard" flip soft title="Overzicht voor de eigenaar, zonder micromanagen"
        body={'Jij ziet in één oogopslag wat er speelt: welke taken open staan, wat er is afgerond en waar het stokt. Je team werkt voorspelbaar, en jij houdt de regie zonder er bovenop te hoeven zitten.'}
        visual={<Phone w={258}><TaskOverviewScreen /></Phone>} />

      <FeatureRow icon="calendar-days" title="Plan slim met een agenda voor elk soort afspraak"
        body={'Een gym draait op meer dan alleen lessen. Maak aparte agenda’s aan voor personal training, intakes, voedingsintakes, kennismakingen of evaluatiegesprekken, elk met hun eigen beschikbaarheid en coaches.\n\nZo zie je in één oogopslag wie waarvoor beschikbaar is en kunnen leden zichzelf inboeken voor precies het juiste type afspraak. Geen dubbele boekingen, geen heen-en-weer.'}
        visual={<AgendasMock />} />

      <MiniGrid eyebrow="En verder" title="Een team dat voorspelbaar draait." items={[
        { icon: 'message-circle', title: 'Geen losse WhatsApp-groepjes', body: 'Alle taken en ledencontact op één plek, in plaats van verspreid over chats die niemand terugleest.' },
        { icon: 'repeat', title: 'Voorspelbaar, elke dag', body: 'Vaste flows zorgen dat dezelfde dingen op dezelfde momenten gebeuren. Niet afhankelijk van wie er toevallig aan denkt.' },
        { icon: 'shield-check', title: 'Niets glipt er tussendoor', body: 'Taken blijven staan tot ze af zijn. Geen lead, lid of moment dat ongemerkt verdwijnt.' },
      ]} />
    </React.Fragment>
  );
}

/* ============================ Website.jsx ============================ */
/* Website — feature detail page voor het "Jouw website" blok op home.
   Hero, alternerende feature-rows met de laptop/telefoon/event mockups en
   een "en verder" grid. */
function Website() {
  useReveal();
  useLucide();
  return (
    <React.Fragment>
      <PageHero eyebrow="GymOps · Jouw website" title="Een website die werkt voor" accent="jouw gym"
        sub="Geen standaard thema, maar een site op maat die bezoekers omzet in kennismakingen. Gebouwd in dezelfde techniek als grote merken: snel, vindbaar en helemaal van jou."
        cta={{ primary: 'Plan een demo' }} />

      <FeatureRow icon="search" title="Gevonden in Google én AI"
        body={'Je site is technisch geoptimaliseerd voor zoekmachines en AI-assistenten. Wie zoekt naar een gym in jouw plaats, komt bij jou uit, niet bij de concurrent een dorp verderop.'}
        visual={<GoogleSearchMock />} />

      <FeatureRow icon="palette" flip soft title="Op maat, in jouw merk"
        body={'Geen page builder of WordPress-thema dat eruitziet als dat van honderd andere gyms. Een ontwerp op maat in jouw kleuren en toon, dat er op elk scherm strak uitziet.'}
        visual={<HomeShowcase />} />

      <FeatureRow icon="zap" title="Elke bezoeker wordt een lead"
        body={'Een slim formulier vangt bezoekers op het juiste moment. Wie zich aanmeldt, komt direct in GymOps binnen en wordt automatisch opgevolgd. Geen aanvraag blijft liggen.'}
        visual={<Laptop filled />} />

      <FeatureRow icon="ticket" flip soft title="Eventpagina's in vijf minuten live"
        body={'Bring-a-Friend events, hyrox-simulaties of een open dag: zet een complete eventpagina live, inclusief online betaling, bevestiging en de berichtenflows eromheen.'}
        visual={<EventFlowStage />} />

      <MiniGrid eyebrow="En verder" title="Alles rond je website, geregeld." items={[
        { icon: 'gauge', title: 'Razendsnel, ook op mobiel', body: 'Gebouwd in moderne techniek (dezelfde als bedrijven als Netflix en Spotify). Geen trage laadtijden die bezoekers wegjagen.' },
        { icon: 'wrench', title: 'Zelf aanpassen, direct live', body: 'Nieuwe abonnementsvorm, tariefswijziging of een nieuwe coach? Je past het zelf aan vanuit je GymOps-dashboard en het staat meteen live. Geen wachttijd, geen offertes.' },
        { icon: 'link', title: 'Website en opvolging werken samen', body: 'Je website werkt samen met de flows van GymOps. Gebruik je SportBit? Dan is er een directe koppeling. Voor andere reserveringssystemen bekijken we op aanvraag wat mogelijk is.' },
        { icon: 'credit-card', title: 'Online betalen en inschrijven', body: 'Bezoekers boeken een kennismaking of rekenen een event direct af via iDEAL. Minder mailtjes, meer inschrijvingen.' },
        { icon: 'shield-check', title: 'Veilig en onderhoudsvrij', body: 'Hosting, beveiliging en updates regelen wij. Jij hebt er geen omkijken naar en je site is altijd up-to-date.' },
        { icon: 'chart-column', title: 'Inzicht in wat werkt', body: 'Zie waar je leads vandaan komen, zodat je weet welke kanalen het meeste opleveren voor jouw gym.' },
      ]} />
    </React.Fragment>
  );
}

/* ============================ Prijzen.jsx ============================ */
/* Prijzen page — two plan cards (Flow highlighted, Flow+Pulse coming soon),
   G2 rating, four-week onboarding timeline, and an FAQ accordion. */
function PlanCard({ p, m }) {
  const soon = p.comingSoon;
  return (
    <div data-reveal style={{
      position: 'relative', display: 'flex', flexDirection: 'column',
      background: '#fff', borderRadius: 24, padding: m ? '32px 24px' : 36,
      border: soon ? '1.5px dashed var(--border-strong)' : '2px solid var(--mint)',
      boxShadow: soon ? 'none' : 'var(--shadow-card)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: soon ? 'var(--fg3)' : 'var(--mint-deep)' }}>{p.productLabel}</span>
        <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', padding: '4px 9px', borderRadius: 999,
          background: soon ? '#F3F4F6' : 'var(--mint-tint)', color: soon ? 'var(--fg3)' : 'var(--mint-deep)' }}>{p.status}</span>
      </div>
      <h3 style={{ fontSize: 30, color: soon ? 'var(--fg3)' : 'var(--fg1)' }}>{p.name}</h3>
      <div style={{ marginTop: 16, display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: soon ? 30 : 48, fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1, color: soon ? 'var(--fg3)' : 'var(--fg1)' }}>{p.price}</span>
        {p.period && <span style={{ fontSize: 18, color: 'var(--fg3)' }}>{p.period}</span>}
      </div>
      <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--fg3)', marginTop: 16 }}>{p.disclaimer}</p>
      {p.yearly && <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--fg3)', marginTop: 8 }}>{p.yearly}</p>}
      <a href={BOOKING_URL} onClick={openLeadFormClick} className={'btn ' + (soon ? 'btn-outline' : 'btn-primary')} style={{ marginTop: 22, justifyContent: 'center', width: '100%' }}>
        {p.cta}<Icon data-lucide={p.ctaIcon}></Icon>
      </a>
      {p.featureGroups ? (
        <div style={{ margin: '28px 0 0', padding: '24px 0 0', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 22 }}>
          {p.featureGroups.map((g, gi) => (
            <div key={gi}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 13 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 26, height: 26, borderRadius: 8, background: soon ? '#F3F4F6' : 'var(--mint-tint)', flexShrink: 0 }}>
                  <Icon data-lucide={g.icon} style={{ width: 14, height: 14, color: soon ? 'var(--fg3)' : 'var(--mint-deep)' }}></Icon>
                </span>
                <span style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: soon ? 'var(--fg3)' : 'var(--ink)' }}>{g.title}</span>
              </div>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 11 }}>
                {g.items.map((it, ii) => (
                  <li key={ii} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 14, lineHeight: 1.5, color: soon ? 'var(--fg3)' : 'var(--fg2)' }}>
                    <Icon data-lucide={it.icon} style={{ width: 16, height: 16, color: soon ? 'var(--border-strong)' : 'var(--mint-deep)', flexShrink: 0, marginTop: 2 }}></Icon>{it.text}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <ul style={{ listStyle: 'none', margin: '28px 0 0', padding: '24px 0 0', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {p.features.map((f, i) => (
            <li key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 14, lineHeight: 1.5, color: soon ? 'var(--fg3)' : 'var(--fg2)' }}>
              <Icon data-lucide="check" style={{ width: 18, height: 18, color: soon ? 'var(--border-strong)' : 'var(--mint)', flexShrink: 0, marginTop: 2 }}></Icon>{f}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Faq({ q, a }) {
  return (
    <details style={{ borderBottom: '1px solid var(--border)' }}>
      <summary style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '22px 0', cursor: 'pointer', listStyle: 'none' }}>
        <span style={{ fontSize: 18, fontWeight: 700, color: 'var(--fg1)' }}>{q}</span>
        <Icon data-lucide="chevron-down" className="faq-chev" style={{ width: 20, height: 20, color: 'var(--mint-deep)', flexShrink: 0 }}></Icon>
      </summary>
      <p style={{ fontSize: 15.5, lineHeight: 1.65, color: 'var(--fg3)', padding: '0 0 22px' }}>{a}</p>
    </details>
  );
}

function Prijzen() {
  useReveal();
  useLucide();
  useStartAnchor();
  const m = useIsMobile();
  const D = GOP.prijzen;
  const plan = D.plans.find((p) => !p.comingSoon) || D.plans[0];
  return (
    <React.Fragment>
      <PricingOverview background={<HeaderBg />} price={plan.price} period={plan.period}
        terms={plan.disclaimer} yearly={plan.yearly} demoUrl={BOOKING_URL}
        onDemoClick={openLeadFormClick} mentorExtra={MS.voorwaarden.extraPrijs} mentorTotal={MS.voorwaarden.prijs} />

      {/* De bestaande rekentool blijft ongewijzigd, na het directe prijsaanbod. */}
      <KostenSom />
      <RoutekaartTeaser />

      {/* Prijsoverzicht — value stack + merk-bonus + de prijs */}
      <section className="section" id="wat-je-krijgt" style={{ scrollMarginTop: 90 }}>
        <div className="wrap" style={{ maxWidth: 720 }}>
          <SectionHead eyebrow="Wat je krijgt" title="Reken maar uit wat dit los zou kosten." sub="Een websitebureau, een marketeer, een planner én een retentiesysteem. Bij GymOps zit het in één abonnement." max={620} />
          <div data-reveal className="card" style={{ marginTop: 44, padding: m ? '24px 20px' : '36px 40px' }}>
            {[
              { label: 'Website op maat + doorlopend onderhoud', sub: 'Gebouwd op maat, zelf aan te passen en direct live', value: '€300' },
              { label: 'Leadopvolging 24/7', sub: 'WhatsApp en e-mail, automatisch tot er reactie is', value: '€375' },
              { label: 'Ledenbehoud', sub: 'Mijlpalen, handgeschreven kaarten, reactivatie', value: '€325' },
              { label: 'Team-aansturing & takensysteem', sub: 'Elke taak bij de juiste coach, niets blijft liggen', value: '€175' },
              { label: 'Slim plannen met meerdere agenda’s', sub: 'PT, intakes, kennismakingen, eigen beschikbaarheid', value: '€125' },
              { label: 'Reviews & merk-marketing', sub: 'Google reviews, social posts, deelbare mijlpalen', value: '€300' },
              { label: 'Directe SportBit-koppeling', sub: 'Extra reserveringsdata voor ledenbehoud, als je SportBit gebruikt', value: '€150' },
              { label: 'Onboarding & support van gym owners', sub: '4 begeleide calls, inrichting en de GymOps Academy', value: '€250' },
            ].map((r, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 14, padding: '14px 0', borderTop: i === 0 ? 'none' : '1px solid var(--border)' }}>
                <Icon data-lucide="check" style={{ width: 18, height: 18, color: 'var(--mint-deep)', flexShrink: 0, marginTop: 3 }}></Icon>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: m ? 15 : 16, fontWeight: 700, color: 'var(--ink)' }}>{r.label}</div>
                  <div style={{ fontSize: 13, color: 'var(--fg3)', marginTop: 2 }}>{r.sub}</div>
                </div>
                <div style={{ fontSize: m ? 15 : 16, fontWeight: 700, color: 'var(--fg2)', whiteSpace: 'nowrap' }}>{r.value}<span style={{ fontSize: 11, color: 'var(--fg3)', fontWeight: 600 }}>/mnd</span></div>
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 18, paddingTop: 18, borderTop: '2px solid var(--ink)' }}>
              <span style={{ fontSize: m ? 15 : 17, fontWeight: 700, color: 'var(--fg2)' }}>Totale waarde</span>
              <span style={{ fontSize: m ? 20 : 24, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-.02em' }}>€2.000<span style={{ fontSize: 12, color: 'var(--fg3)', fontWeight: 600 }}>/mnd</span></span>
            </div>
          </div>

          {/* Merk-bonus: hoort logisch bij het prijsoverzicht */}
          <div data-reveal style={{ marginTop: 22, background: 'var(--mint-tint)', border: '1px solid var(--border)', borderRadius: 18, padding: m ? '24px 20px' : '28px 32px' }}>
            <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--mint-deep)', marginBottom: 6 }}>Ook voor je zichtbaarheid</div>
            <h4 style={{ fontSize: m ? 19 : 22, fontWeight: 800, letterSpacing: '-.02em', color: 'var(--ink)' }}>Je leden bouwen mee aan je merk</h4>
            <p style={{ fontSize: 14.5, lineHeight: 1.6, color: 'var(--fg2)', marginTop: 8 }}>Dezelfde functies helpen je gym ook zichtbaar te worden: via reviews, gedeelde mijlpalen en persoonlijk contact.</p>
            <div style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : 'repeat(2, 1fr)', gap: m ? 12 : 16, marginTop: 20 }}>
              {[
                { icon: 'star', title: 'Reviews komen vanzelf binnen', body: 'GymOps vraagt leden automatisch om een Google review op piekmomenten. Beter vindbaar én betrouwbaarder.' },
                { icon: 'share-2', title: 'Mijlpalen die leden zelf delen', body: 'Een 100ste les of PR wordt trots op social gedeeld. Echte mensen, krachtiger dan elke advertentie.' },
                { icon: 'mail', title: 'Ansichtkaarten die rondgaan', body: 'Een onverwachte handgeschreven kaart wordt gefotografeerd en gedeeld, met jouw gym in beeld.' },
                { icon: 'megaphone', title: 'Automatisch zichtbaar op social', body: 'Consistent zichtbaar blijven met posts vanuit je eigen gym, in jouw merk en toon.' },
              ].map((c, i) => (
                <div key={i} style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 14, padding: m ? 16 : 18, display: 'flex', gap: 13, alignItems: 'flex-start' }}>
                  <div className="icon-chip" style={{ width: 38, height: 38, borderRadius: 11, flexShrink: 0 }}><Icon data-lucide={c.icon} style={{ width: 18, height: 18, color: 'var(--mint-deep)' }}></Icon></div>
                  <div>
                    <h5 style={{ fontSize: 15, fontWeight: 700, color: 'var(--fg1)' }}>{c.title}</h5>
                    <p style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--fg3)', marginTop: 5 }}>{c.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>


        </div>
      </section>

      {/* Inrichting en begeleiding, met dezelfde startuitleg als op de homepage. */}
      <section className="section" id="starten" style={{ scrollMarginTop: 90 }}>
        <div className="wrap">
          <SectionHead eyebrow={D.onboarding.eyebrow} title={D.onboarding.title} sub={D.onboarding.sub} max={620} />
          <PricingStart />
        </div>
      </section>

      {/* FAQ */}
      <section className="section section-soft">
        <div className="wrap" style={{ maxWidth: 760 }}>
          <h2 style={{ textAlign: 'center' }} data-reveal>{D.faqTitle}</h2>
          <div style={{ marginTop: 44, borderTop: '1px solid var(--border)' }} data-reveal>
            {D.faqs.map((f, i) => <Faq key={i} q={f.q} a={f.a} />)}
          </div>
        </div>
      </section>
    </React.Fragment>
  );
}

/* ============================ Klanten.jsx ============================ */
/* Klanten page — stat band, two featured founder/owner quotes, a testimonial
   wall, a short-quote marquee and the trusted-gym logo row. */
function Klanten() {
  useReveal();
  useLucide();
  const D = GOP.klanten;
  const logos = D.trusted.concat(D.trusted);
  return (
    <React.Fragment>
      <PageHero eyebrow={D.hero.eyebrow} title={D.hero.title} sub={D.hero.sub} />

      {/* Trusted logos */}
      <section style={{ padding: '0 0 96px' }}>
        <div className="wrap">
          <p style={{ textAlign: 'center', fontSize: 13, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--fg3)', marginBottom: 30 }}>Vertrouwd door</p>
        </div>
        <div className="marquee">
          <div className="marquee-track">
            {logos.map((l, i) => (
              <a key={i} href={l.url} target="_blank" rel="noopener noreferrer" title={l.name} aria-label={l.name} style={{ width: 150, height: 52, marginRight: 60, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <img src={GO.A + l.src} alt={l.name} style={{ maxHeight: 46, maxWidth: 130, objectFit: 'contain', filter: 'grayscale(1)', opacity: .6, transform: l.scale ? `scale(${l.scale})` : undefined }} />
              </a>
            ))}
          </div>
        </div>
      </section>
    </React.Fragment>
  );
}

/* ============================ OverOns.jsx ============================ */
/* Over ons page — founder stories (checkerboard), values, and the
   "why gym owners choose GymOps" grid. */
function FounderRow({ f, flip, m }) {
  const photo = (
    <div style={{ flex: m ? 'none' : '0 0 340px' }}>
      <div data-reveal style={{ position: 'relative', borderRadius: 20, overflow: 'hidden', boxShadow: 'var(--shadow-card)', background: 'var(--bg-soft)' }}>
        <img src={GO.A + f.photo} alt={f.name} style={{ width: '100%', height: m ? 320 : 420, objectFit: 'cover', display: 'block' }} />
      </div>
    </div>
  );
  const text = (
    <div style={{ flex: 1 }}>
      <div data-reveal>
        <h3 style={{ fontSize: 28 }}>{f.name}</h3>
        <div className="eyebrow" style={{ marginTop: 8 }}>{f.role}</div>
        <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {f.bio.split('\n\n').map((para, i) => (
            <p key={i} style={{ fontSize: 16, lineHeight: 1.7, color: 'var(--fg2)' }}>{para}</p>
          ))}
        </div>
      </div>
    </div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: m ? 'column' : 'row', gap: m ? 28 : 56, alignItems: 'flex-start' }}>
      {(!m && flip) ? <React.Fragment>{text}{photo}</React.Fragment> : <React.Fragment>{photo}{text}</React.Fragment>}
    </div>
  );
}

function OverOns() {
  useReveal();
  useLucide();
  const m = useIsMobile();
  const D = GOP.overons;
  return (
    <React.Fragment>
      <PageHero eyebrow={D.hero.eyebrow} title={D.hero.title} sub={D.hero.sub} />

      {/* Founders */}
      <section className="section">
        <div className="wrap" style={{ display: 'flex', flexDirection: 'column', gap: m ? 56 : 88 }}>
          {D.founders.map((f, i) => <FounderRow key={i} f={f} flip={i % 2 === 1} m={m} />)}
        </div>
      </section>

      {/* Values */}
      <section className="section section-dark">
        <div className="wrap">
          <SectionHead title={D.valuesTitle} dark />
          <div style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : 'repeat(3, 1fr)', gap: m ? 28 : 40, marginTop: 52 }} data-reveal-stagger>
            {D.values.map((v, i) => (
              <div key={i}>
                <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: '-.02em', color: 'var(--mint-light)' }}>{v.number}</div>
                <h4 style={{ fontSize: 20, color: '#fff', marginTop: 14 }}>{v.title}</h4>
                <p style={{ fontSize: 15, lineHeight: 1.65, color: 'rgba(255,255,255,.65)', marginTop: 10 }}>{v.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why GymOps */}
      <section className="section section-soft">
        <div className="wrap">
          <SectionHead eyebrow="Waarom GymOps" title={D.whyTitle} />
          <div style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : '1fr 1fr', gap: 24, marginTop: 52 }} data-reveal-stagger>
            {D.why.map((w, i) => (
              <div key={i} className="card" style={{ padding: m ? 26 : 32, display: 'flex', gap: 18, alignItems: 'flex-start', gridColumn: w.wide && !m ? '1 / -1' : undefined }}>
                <div className="icon-chip" style={{ marginTop: 2 }}><Icon data-lucide={w.icon}></Icon></div>
                <div>
                  <h4 style={{ fontSize: 19 }}>{w.title}</h4>
                  <p style={{ fontSize: 15, lineHeight: 1.65, color: 'var(--fg3)', marginTop: 8 }}>{w.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </React.Fragment>
  );
}

/* ============================ Privacy.jsx ============================ */
/* Privacyverklaring: statische tekstpagina in huisstijl. */
const legalH2 = { fontSize: 24, fontWeight: 800, letterSpacing: '-.02em', color: 'var(--fg1)', marginTop: 48, marginBottom: 14 };
const legalH3 = { fontSize: 18, fontWeight: 700, color: 'var(--fg1)', marginTop: 28, marginBottom: 8 };
const legalP = { fontSize: 16, lineHeight: 1.7, color: 'var(--fg3)', marginTop: 12 };
const legalUl = { margin: '12px 0 0', paddingLeft: 22, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 16, lineHeight: 1.7, color: 'var(--fg3)' };
const legalMail = <a href="mailto:contact@gymops.nl" style={{ color: 'var(--mint-deep)', fontWeight: 600 }}>contact@gymops.nl</a>;

function Privacy() {
  useReveal();
  return (
    <React.Fragment>
      <PageHero eyebrow="GymOps · Privacy" title="Privacyverklaring" sub="Laatst bijgewerkt: 12 juni 2026" />
      <section className="section" style={{ background: '#fff' }}>
        <div className="wrap" style={{ maxWidth: 760 }}>
          <p style={legalP}>GymOps is een product van GymOps BV, gevestigd te Alkmaar, ingeschreven bij de Kamer van Koophandel onder nummer 42079442. In deze privacyverklaring leggen wij uit welke persoonsgegevens wij verzamelen via onze website gymops.nl en in het kader van onze dienstverlening, waarom wij dat doen en welke rechten je hebt.</p>
          <p style={legalP}>Vragen over deze privacyverklaring of over de verwerking van je gegevens kun je stellen via {legalMail}.</p>

          <h2 style={legalH2}>1. Wie is verantwoordelijk voor je gegevens?</h2>
          <p style={legalP}>GymOps BV is de verwerkingsverantwoordelijke voor de persoonsgegevens die wij verzamelen via onze website en bij het aangaan en uitvoeren van overeenkomsten met onze klanten.</p>
          <p style={legalP}><strong style={{ color: 'var(--fg1)' }}>Let op:</strong> ben jij lid van een sportschool of CrossFit gym die gebruikmaakt van GymOps? Dan is die sportschool de verwerkingsverantwoordelijke voor jouw gegevens. Wij verwerken die gegevens uitsluitend in opdracht van de sportschool, als verwerker. Voor vragen over jouw gegevens kun je in dat geval terecht bij je eigen sportschool.</p>

          <h2 style={legalH2}>2. Welke gegevens verzamelen wij en waarom?</h2>
          <h3 style={legalH3}>Website en contact</h3>
          <p style={legalP}>Wanneer je contact met ons opneemt via de website, een demo aanvraagt of informatie opvraagt, verwerken wij:</p>
          <ul style={legalUl}>
            <li>Naam</li>
            <li>E-mailadres</li>
            <li>Telefoonnummer</li>
            <li>Naam van je sportschool of bedrijf</li>
            <li>De inhoud van je bericht</li>
          </ul>
          <p style={legalP}><strong style={{ color: 'var(--fg1)' }}>Doel:</strong> het beantwoorden van je vraag, het inplannen van een demo en het opvolgen van je aanvraag.<br />
            <strong style={{ color: 'var(--fg1)' }}>Grondslag:</strong> gerechtvaardigd belang (het kunnen reageren op jouw verzoek) en, waar van toepassing, het nemen van stappen voorafgaand aan het sluiten van een overeenkomst.<br />
            <strong style={{ color: 'var(--fg1)' }}>Bewaartermijn:</strong> 12 maanden na laatste contact, tenzij je klant wordt.</p>
          <h3 style={legalH3}>Klantgegevens</h3>
          <p style={legalP}>Word je klant van GymOps, dan verwerken wij aanvullend:</p>
          <ul style={legalUl}>
            <li>Bedrijfsgegevens (bedrijfsnaam, KvK-nummer, btw-nummer, adres)</li>
            <li>Contactgegevens van contactpersonen</li>
            <li>Betaalgegevens (afgehandeld via onze betaaldienstverlener Stripe; wij slaan zelf geen volledige betaalgegevens op)</li>
            <li>Accountgegevens voor toegang tot het platform</li>
          </ul>
          <p style={legalP}><strong style={{ color: 'var(--fg1)' }}>Doel:</strong> het uitvoeren van de overeenkomst, facturatie, support en accountbeheer.<br />
            <strong style={{ color: 'var(--fg1)' }}>Grondslag:</strong> uitvoering van de overeenkomst en wettelijke verplichtingen (zoals de fiscale bewaarplicht).<br />
            <strong style={{ color: 'var(--fg1)' }}>Bewaartermijn:</strong> gedurende de looptijd van de overeenkomst. Administratieve gegevens bewaren wij 7 jaar conform de fiscale bewaarplicht.</p>
          <h3 style={legalH3}>Marketing</h3>
          <p style={legalP}>Wij kunnen je e-mailadres gebruiken om je te informeren over GymOps, bijvoorbeeld via een nieuwsbrief of productupdates.</p>
          <p style={legalP}><strong style={{ color: 'var(--fg1)' }}>Grondslag:</strong> toestemming, of gerechtvaardigd belang wanneer je al klant bent. Je kunt je bij elk bericht afmelden via de afmeldlink.</p>
          <h3 style={legalH3}>Cookies en tracking</h3>
          <p style={legalP}>Onze website gebruikt uitsluitend functionele cookies die noodzakelijk zijn voor het goed functioneren van de website.</p>

          <h2 style={legalH2}>3. Met wie delen wij je gegevens?</h2>
          <p style={legalP}>Wij verkopen je gegevens nooit aan derden. Wij delen gegevens alleen met partijen die ons helpen onze dienst te leveren (subverwerkers), waaronder:</p>
          <ul style={legalUl}>
            <li><strong style={{ color: 'var(--fg1)' }}>HighLevel Inc. (LeadConnector):</strong> het platform waarop de GymOps omgeving draait, inclusief e-mail, sms en telefonie</li>
            <li><strong style={{ color: 'var(--fg1)' }}>Sportbit:</strong> ledenadministratiesysteem waarmee GymOps koppelt</li>
            <li><strong style={{ color: 'var(--fg1)' }}>Stripe:</strong> betalingsverwerking</li>
            <li><strong style={{ color: 'var(--fg1)' }}>Meta Platforms:</strong> WhatsApp Business berichten</li>
          </ul>
          <p style={legalP}>Met deze partijen hebben wij afspraken gemaakt over de beveiliging en verwerking van persoonsgegevens.</p>

          <h2 style={legalH2}>4. Hoe beveiligen wij je gegevens?</h2>
          <p style={legalP}>Wij nemen passende technische en organisatorische maatregelen om je gegevens te beschermen tegen verlies, misbruik en ongeautoriseerde toegang. Denk aan versleutelde verbindingen (TLS), toegangsbeheer en het beperken van toegang tot gegevens tot medewerkers die deze nodig hebben voor hun werk.</p>

          <h2 style={legalH2}>5. Jouw rechten</h2>
          <p style={legalP}>Op grond van de AVG heb je de volgende rechten:</p>
          <ul style={legalUl}>
            <li><strong style={{ color: 'var(--fg1)' }}>Inzage:</strong> opvragen welke gegevens wij van je hebben</li>
            <li><strong style={{ color: 'var(--fg1)' }}>Rectificatie:</strong> onjuiste gegevens laten corrigeren</li>
            <li><strong style={{ color: 'var(--fg1)' }}>Verwijdering:</strong> je gegevens laten wissen, voor zover er geen wettelijke bewaarplicht geldt</li>
            <li><strong style={{ color: 'var(--fg1)' }}>Beperking:</strong> de verwerking van je gegevens laten beperken</li>
            <li><strong style={{ color: 'var(--fg1)' }}>Bezwaar:</strong> bezwaar maken tegen verwerking op grond van gerechtvaardigd belang, waaronder direct marketing</li>
            <li><strong style={{ color: 'var(--fg1)' }}>Overdraagbaarheid:</strong> je gegevens in een gangbaar formaat ontvangen</li>
            <li><strong style={{ color: 'var(--fg1)' }}>Toestemming intrekken:</strong> gegeven toestemming op elk moment intrekken</li>
          </ul>
          <p style={legalP}>Je kunt een verzoek indienen via {legalMail}. Wij reageren binnen één maand. Om je identiteit te verifiëren kunnen wij om aanvullende informatie vragen.</p>
          <p style={legalP}>Ben je het niet eens met hoe wij met je gegevens omgaan? Dan kun je een klacht indienen bij de Autoriteit Persoonsgegevens via <a href="https://autoriteitpersoonsgegevens.nl" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--mint-deep)', fontWeight: 600 }}>autoriteitpersoonsgegevens.nl</a>.</p>

          <h2 style={legalH2}>6. Wijzigingen</h2>
          <p style={legalP}>Wij kunnen deze privacyverklaring aanpassen. De meest actuele versie staat altijd op gymops.nl. Bij ingrijpende wijzigingen informeren wij onze klanten actief.</p>

          <h2 style={legalH2}>Contact</h2>
          <p style={legalP}>GymOps BV<br />Alkmaar<br />KvK: 42079442<br />E-mail: {legalMail}</p>
        </div>
      </section>
    </React.Fragment>
  );
}

/* ---- Page assemblies (Nav + content + CtaFooter), faithful to the prototype html ---- */
function Home() {
  useReveal();
  return (
    <React.Fragment>
      <Nav />
      <Hero />
      <PromiseCards />
      <PinnedFeature num={1} eyebrow="GymOps · Leadopvolging" title="Verander je leads in leden."
        items={[
          { icon: 'zap', title: 'Binnen 1 minuut reactie', body: 'Elke nieuwe lead krijgt direct een WhatsApp én e-mail. Snelheid is de grootste factor in conversie.' },
          { icon: 'inbox', title: 'Elk kanaal automatisch binnen', body: 'Website, Meta Ads, QR-code of een DM: alles komt op één plek binnen, gekoppeld aan dezelfde lead.' },
          { icon: 'repeat', title: 'Opvolging tot er reactie is', body: 'Geen reactie? GymOps blijft opvolgen in een natuurlijk ritme, op het juiste moment van de dag.' },
        ]}
        link={{ label: 'meer over leadopvolging', href: 'leadopvolging.html' }}
        steps={5}
        renderGraphic={(step) => <LeadFlowStage step={step} />} />
      <LedenervaringHome />
      <PinnedFeature num={3} eyebrow="GymOps · Team-aansturing" title="Je team draait, jij houdt de regie."
        items={[
          { icon: 'circle-check-big', title: 'Elke taak naar de juiste coach', body: 'GymOps maakt automatisch een taak aan en wijst die toe. Geen losse WhatsApp-groepjes meer.' },
          { icon: 'clock', title: 'Niet opgepakt blijft staan', body: 'Een taak verdwijnt niet. Hij komt morgen terug tot hij is afgehandeld.' },
          { icon: 'users', title: 'Uitval? Collega neemt over', body: 'Openstaande taken neem je in één klik over. Het werk loopt door, ook bij ziekte of vakantie.' },
        ]}
        link={{ label: 'meer over team-aansturing', href: 'team-aansturing.html' }}
        staticStep={0}
        renderGraphic={() => <Phone w={258} className="gfx-warm"><TaskOverviewScreen /></Phone>} />
      <PinnedFeature soft eyebrow="GymOps · Jouw website" title="Een website die werkt voor jouw gym."
        items={[
          { icon: 'search', title: 'Gevonden in Google én AI', body: 'Technisch geoptimaliseerd voor zoekmachines en AI. Wie zoekt naar een gym in jouw plaats, vindt jou.' },
          { icon: 'palette', title: 'Op maat, in jouw merk', body: 'Geen standaard thema. Een site op maat in dezelfde techniek als grote merken: snel, strak en helemaal van jou.' },
          { icon: 'ticket', title: 'Op maat gemaakte eventpagina\'s', body: 'Voor Bring-a-Friend events, hyrox-simulaties of wedstrijden. Inclusief betaling en berichtenflows.' },
        ]}
        link={{ label: 'meer over je website', href: 'website.html' }}
        staticStep={0}
        renderGraphic={(step) => <EventFlowStage step={step} />} />
      <PlatformStrip />
      <Integrations />
      <CtaFooter />
    </React.Fragment>
  );
}

function LeadopvolgingPage() { return (<React.Fragment><Nav current="leadopvolging.html" /><Leadopvolging /><CtaFooter /></React.Fragment>); }
function LedenervaringPage() { return (<React.Fragment><Nav current="ledenbehoud.html" /><Ledenervaring /><CtaFooter /></React.Fragment>); }
function TeamAansturingPage() { return (<React.Fragment><Nav current="team-aansturing.html" /><TeamAansturing /><CtaFooter /></React.Fragment>); }
function WebsitePage() { return (<React.Fragment><Nav current="website.html" /><Website /><CtaFooter /></React.Fragment>); }
function PrijzenPage() { return (<React.Fragment><Nav current="prijzen.html" /><Prijzen /><CtaFooter /></React.Fragment>); }
function KlantenPage() { return (<React.Fragment><Nav current="klanten.html" /><Klanten /><CtaFooter /></React.Fragment>); }
function OverOnsPage() { return (<React.Fragment><Nav current="over-ons.html" /><OverOns /><CtaFooter /></React.Fragment>); }
function PrivacyPage() { return (<React.Fragment><Nav /><Privacy /><CtaFooter noCta /></React.Fragment>); }


/* ============================ Mentorschap ============================ */
/* Mentorschap: een mentor die live meekijkt in jouw GymOps. Teksten in MS. */
const MS = {
  video: { id: 'ekUdKW3g28A', title: 'SportBazen #5 · Gevangen in je eigen onderneming. Over loslaten, prijzen verhogen en bouwen.', duur: '46 minuten' },
  hero: {
    eyebrow: 'Mentorschap',
    title: 'Een systeem dat voor je werkt,',
    accent: 'met een mentor die met jou werkt',
    sub: 'Elke businesscoach werkt met wat jij vertelt in een wekelijks gesprek. Jouw mentor ziet wat er echt gebeurt in jouw GymOps: je leads, je opvolging, je verloop en je taken. Van dag tot dag.',
    cta: 'Vraag een plek aan',
  },
  hoe: {
    eyebrow: 'Hoe het werkt',
    title: 'Sturing op wat er gebeurt, niet op wat je dacht dat er gebeurde.',
    items: [
      { icon: 'eye', title: 'Live meekijken in jouw GymOps', body: 'Je mentor heeft toegang tot jouw systeem. Geen export, geen rapport, maar dezelfde schermen als jij. Hij ziet welke lead bleef liggen, welk lid wegzakt en welke taak niet is opgepakt.' },
      { icon: 'message-square-text', title: 'Gerichte feedback op wat je doet', body: 'Geen algemene adviezen uit een boek. Je hoort precies wat er deze week beter kon, waarom, en wat je morgen anders doet. Ook als je er zelf niet om vraagt.' },
      { icon: 'trending-up', title: 'Sturing op je cijfers', body: 'Vaste momenten waarop je samen naar je leads, je verloop en je omzet per lid kijkt. Naast de cijfers van de andere gyms op GymOps, zodat je weet wat een goed cijfer is.' },
    ],
  },
  waarom: {
    eyebrow: 'Waarom wij dit doen',
    title: 'Jeroen had zelf vier, vijf businesscoaches. Geen van hen kon in zijn systeem kijken.',
    body: 'In de podcast SportBazen vertelt Jeroen hoe hij CrossFit Leiden van een baan die hij zelf had verzonnen naar een gezond bedrijf bracht: leren verkopen, de prijs durven vragen die het waard is, processen bouwen en uiteindelijk zelf uit de dagelijkse operatie stappen. Elke coach onderweg hielp, maar elke coach werkte met wat Jeroen vertelde. Wat hij miste, is precies wat wij nu doen: iemand die meekijkt in wat er werkelijk gebeurt.',
    onderschrift: 'Het hele gesprek, 46 minuten. Over loslaten, prijzen verhogen en bouwen.',
  },
  wie: {
    eyebrow: 'Wie je mentors zijn',
    title: 'Twee gym-eigenaren die de route zelf lopen.',
    body: 'Je mentors zijn Bart en Jeroen. Allebei eigenaar van een gym die volledig op GymOps draait, allebei met dezelfde cijfers op het scherm als jij. Wat ze zien in jouw systeem, hebben ze zelf ook gezien.',
  },
  voorwaarden: {
    eyebrow: 'Voorwaarden',
    title: 'Eén prijs, één afspraak, tien plekken.',
    prijs: '€ 1.050',
    extraPrijs: '€ 600',
    periode: '/ maand',
    opbouw: 'GymOps € 450 + mentorschap € 600, excl. btw.',
    punten: [
      'Alleen in combinatie met GymOps. Zonder systeem valt er niets mee te kijken.',
      'Altijd 1-op-1. Geen groepscalls, geen cursus.',
      'Minimaal zes maanden. Korter heeft geen zin, gedrag verandert niet in een maand.',
      'Tien plekken. Meer kunnen wij niet dagelijks bijhouden, en dat is precies het punt.',
    ],
    cta: 'Vraag een plek aan',
    voet: 'Na je aanvraag plannen we een gesprek van 30 minuten. Daarin kijken we of het past, voor jou en voor ons.',
  },
  teaser: {
    pill: 'Nieuw · 10 plekken',
    title: 'Wil je iemand die dagelijks meekijkt in jouw systeem?',
    body: 'Met mentorschap krijg je Bart en Jeroen als mentor. Niet op basis van wat jij vertelt, maar op basis van wat jouw GymOps laat zien. 1-op-1, minimaal zes maanden.',
    link: 'meer over mentorschap',
  },
};

function VideoFrame({ id, title }) {
  return (
    <div style={{ position: 'relative', paddingTop: '56.25%', borderRadius: 20, overflow: 'hidden', background: '#000', boxShadow: 'var(--shadow-lg)' }}>
      <iframe src={'https://www.youtube-nocookie.com/embed/' + id + '?rel=0'} title={title} loading="lazy"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen />
    </div>
  );
}

function Mentorschap() {
  useReveal();
  useLucide();
  const m = useIsMobile();
  const founders = [...GOP.overons.founders].reverse();
  return (
    <React.Fragment>
      <PageHero eyebrow={MS.hero.eyebrow} title={MS.hero.title} accent={MS.hero.accent} sub={MS.hero.sub} cta={{ primary: MS.hero.cta }} />

      {/* Hoe het werkt */}
      <section className="section">
        <div className="wrap">
          <SectionHead eyebrow={MS.hoe.eyebrow} title={MS.hoe.title} max={760} />
          <div data-reveal-stagger style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : 'repeat(3, 1fr)', gap: m ? 14 : 20, marginTop: m ? 30 : 48 }}>
            {MS.hoe.items.map((it, i) => (
              <div key={i} className="card" style={{ padding: m ? 22 : 28, transitionDelay: (i * 0.08) + 's' }}>
                <div className="icon-chip"><Icon data-lucide={it.icon} style={{ width: 22, height: 22, color: 'var(--mint-deep)' }}></Icon></div>
                <h3 style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.25, color: 'var(--ink)', marginTop: 18 }}>{it.title}</h3>
                <p style={{ fontSize: 14.5, lineHeight: 1.6, color: 'var(--fg3)', marginTop: 10 }}>{it.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Waarom, met de podcast */}
      <section className="section section-soft">
        <div className="wrap">
          <div style={{ display: 'flex', flexDirection: m ? 'column' : 'row', gap: m ? 28 : 64, alignItems: 'center' }}>
            <div data-reveal style={{ flex: 1, minWidth: 0 }}>
              <div className="eyebrow" style={{ marginBottom: 16 }}>{MS.waarom.eyebrow}</div>
              <h2 style={{ fontSize: 'clamp(26px,3.2vw,40px)', fontWeight: 800, letterSpacing: '-.025em', color: 'var(--ink)' }}>{MS.waarom.title}</h2>
              <p style={{ fontSize: 16, lineHeight: 1.65, color: 'var(--fg2)', marginTop: 18 }}>{MS.waarom.body}</p>
            </div>
            <div data-reveal style={{ flex: 1.15, minWidth: 0, width: '100%' }}>
              <VideoFrame id={MS.video.id} title={MS.video.title} />
              <p style={{ fontSize: 13.5, color: 'var(--fg3)', marginTop: 12, textAlign: 'center' }}>{MS.waarom.onderschrift}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Wie je mentor is */}
      <section className="section">
        <div className="wrap">
          <SectionHead eyebrow={MS.wie.eyebrow} title={MS.wie.title} sub={MS.wie.body} max={720} />
          <div data-reveal-stagger style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : '1fr 1fr', gap: m ? 14 : 20, marginTop: m ? 30 : 48, maxWidth: 900, marginLeft: 'auto', marginRight: 'auto' }}>
            {founders.map((f, i) => (
              <div key={i} className="card" style={{ overflow: 'hidden', display: 'flex', alignItems: 'center', gap: 18, padding: 18, transitionDelay: (i * 0.08) + 's' }}>
                <img src={GO.A + f.photo} alt={f.name} style={{ width: 92, height: 92, borderRadius: 18, objectFit: 'cover', flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 19, fontWeight: 800, letterSpacing: '-.02em', color: 'var(--ink)' }}>{f.name}</div>
                  <div style={{ fontSize: 13.5, color: 'var(--fg3)', marginTop: 3 }}>{f.role}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Voorwaarden en prijs */}
      <section className="section section-soft">
        <div className="wrap" style={{ maxWidth: 820 }}>
          <SectionHead eyebrow={MS.voorwaarden.eyebrow} title={MS.voorwaarden.title} max={640} />
          <div data-reveal className="card" style={{ marginTop: m ? 30 : 44, padding: m ? '28px 22px' : '40px 44px', border: '2px solid var(--mint)' }}>
            <div style={{ display: 'flex', flexDirection: m ? 'column' : 'row', gap: m ? 22 : 44, alignItems: m ? 'stretch' : 'flex-start' }}>
              <div style={{ flex: '0 0 auto' }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--mint-deep)' }}>GymOps met mentorschap</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 8 }}>
                  <span style={{ fontSize: 48, fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>{MS.voorwaarden.prijs}</span>
                  <span style={{ fontSize: 18, color: 'var(--fg3)' }}>{MS.voorwaarden.periode}</span>
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--fg3)', marginTop: 8 }}>{MS.voorwaarden.opbouw}</div>
              </div>
              <ul style={{ listStyle: 'none', margin: 0, padding: m ? '22px 0 0' : '0 0 0 44px', borderTop: m ? '1px solid var(--border)' : 0, borderLeft: m ? 0 : '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
                {MS.voorwaarden.punten.map((p, i) => (
                  <li key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 15, lineHeight: 1.55, color: 'var(--fg2)' }}>
                    <Icon data-lucide="check" style={{ width: 18, height: 18, color: 'var(--mint)', flexShrink: 0, marginTop: 3 }}></Icon>{p}
                  </li>
                ))}
              </ul>
            </div>
            <div style={{ marginTop: 28, paddingTop: 24, borderTop: '1px solid var(--border)', display: 'flex', flexDirection: m ? 'column' : 'row', gap: 16, alignItems: m ? 'stretch' : 'center', justifyContent: 'space-between' }}>
              <p style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--fg3)', maxWidth: 460, margin: 0 }}>{MS.voorwaarden.voet}</p>
              <a href={BOOKING_URL} onClick={openLeadFormClick} className="btn btn-primary" style={{ justifyContent: 'center' }}>{MS.voorwaarden.cta}<Icon data-lucide="arrow-right"></Icon></a>
            </div>
          </div>
        </div>
      </section>
    </React.Fragment>
  );
}

function MentorschapPage() { return (<React.Fragment><Nav current="mentorschap.html" /><Mentorschap /><CtaFooter noCta /></React.Fragment>); }

/* ============================ Webinar ============================ */
/* Aanmeldpagina voor het webinar "Twee banen, één salaris". Teksten in WB.
   Het formulier stuurt de aanmelding naar een eigen GoHighLevel inbound
   webhook; de workflow daarachter verstuurt de Meet-link en de herinneringen.
   NEXT_PUBLIC_WEBINAR_WEBHOOK_URL (Vercel) gaat voor op de URL hieronder. */
const WEBINAR_WEBHOOK_URL = process.env.NEXT_PUBLIC_WEBINAR_WEBHOOK_URL || 'https://services.leadconnectorhq.com/hooks/5o3lAbdsLNLtkKEcTJYU/webhook-trigger/1ae0861b-e5fe-4fd7-b4ea-76ccbd56adcb';

const WB = {
  hero: {
    eyebrow: 'Gratis webinar',
    title: 'Twee banen,',
    accent: 'één salaris',
    sub: 'Zo kom je als gym-eigenaar uit de operatie. Je bent coach én ondernemer. Wie jou wil vervangen, heeft twee mensen nodig.',
    // De reels beloven "de eerste 90 dagen van een lid": deze zin legt de brug naar de titel.
    brug: 'Je komt er pas uit als nieuwe leden ook blijven zonder dat jij er zelf bovenop zit. Daarom lopen we de eerste 90 dagen van een lid met je door.',
    feiten: [
      { icon: 'calendar', label: 'Donderdag 10 december 2026' },
      { icon: 'clock', label: '12:30 uur, 45 minuten en daarna vragen' },
      { icon: 'video', label: 'Online via Google Meet' },
    ],
  },
  herken: {
    eyebrow: 'Herken je dit?',
    title: 'Je werkt veel en houdt te weinig over.',
    items: [
      { icon: 'calendar-clock', title: 'Je staat zelf de meeste uren op het rooster', body: 'En daarna begint de rest van het werk.' },
      { icon: 'users', title: 'Coaches komen en gaan', body: 'De juiste coach vinden én betalen lukt niet goed.' },
      { icon: 'wallet', title: 'Je werkt veel en houdt te weinig over', body: 'Je uren en je inkomen kloppen niet met elkaar.' },
      { icon: 'compass', title: 'Je weet niet goed wat de volgende stap is', body: 'Je bent coach geworden, het ondernemen kwam erbij.' },
    ],
  },
  getallen: {
    eyebrow: 'Wat je uitrekent',
    title: 'Drie getallen van je eigen gym.',
    sub: 'Je rekent ze tijdens het webinar zelf uit, met de cijfers van je eigen gym.',
    items: [
      { num: '1', title: 'Jouw uurloon', body: 'Wat je jezelf per maand betaalt, gedeeld door al je uren. Ook het rooster, de appjes, de administratie en het schoonmaken.' },
      { num: '2', title: 'Omzet per les', body: 'Je omzet per maand gedeeld door het aantal lessen. Kan deze les een coach betalen?' },
      { num: '3', title: 'Jou vervangen', body: 'Wat het kost als een ander jouw lessen en het werk eromheen overneemt. Is dat meer dan je jezelf betaalt, dan draait je gym op uren die niemand betaalt.' },
    ],
  },
  voorbereiding: {
    eyebrow: 'Kom voorbereid',
    title: 'Dit is geen webinar om naar te luisteren. Je rekent mee.',
    body: 'Zonder je eigen cijfers kun je niet meerekenen. Leg ze vooraf klaar, dan weet je na afloop waar jouw gym staat.',
    kop: 'Leg deze cijfers klaar',
    punten: [
      'Wat je jezelf per maand betaalt',
      'Al je uren per maand: lessen, rooster, appjes, administratie en schoonmaken',
      'Je omzet per maand, exclusief btw',
      'Het aantal lessen dat je per maand draait',
      'Wat een coach je per les kost',
      'Wat een lid gemiddeld per maand betaalt',
      'Hoeveel aanvragen je per maand krijgt',
    ],
    voet: 'Na je aanmelding krijg je een uitleg waarin per cijfer staat hoe je het uitrekent.',
  },
  route: {
    eyebrow: 'De route',
    title: 'Vier stappen om je uren terug te krijgen.',
    items: [
      { num: '1', title: 'Prijs', body: 'Klopt wat een lid je per maand betaalt?' },
      { num: '2', title: 'Verkoop', body: 'Hoeveel abonnementen verkoop je per maand?' },
      { num: '3', title: 'Behoud', body: 'Blijven nieuwe leden na 90 dagen?' },
      { num: '4', title: 'Jezelf vervangen', body: 'Les voor les een coach erin.' },
    ],
    voet: 'Stap 1, 2 en 3 maken elke les meer waard. Stap 4 geeft jou je uren terug. Per stap krijg je één ding mee dat je de dag erna zelf kunt doen.',
  },
  wie: {
    eyebrow: 'Wie wij zijn',
    title: 'Twee gym-eigenaren, geen bureau.',
    body: 'Jeroen is eigenaar van CrossFit Leiden, Bart van CrossFit Alkmaar.',
  },
  form: {
    eyebrow: 'Gratis webinar',
    title: 'Meld je aan voor 10 december',
    sub: 'Je krijgt de link voor Google Meet en een herinnering vooraf.',
    knop: 'Ik ben erbij!',
    voet: 'Het webinar wordt opgenomen. We gebruiken je gegevens alleen voor dit webinar en om contact met je op te nemen.',
    klaarTitel: 'Je bent aangemeld',
    klaarTekst: 'Je ontvangt de link voor Google Meet per mail en WhatsApp. Leg vooraf je zeven cijfers klaar. In de uitleg staat per cijfer hoe je het uitrekent. Tot donderdag 10 december om 12:30 uur.',
    uitlegKnop: 'Download de uitleg (pdf)',
    uitlegUrl: '/downloads/gymops-webinar-zeven-cijfers.pdf',
    cijfersKnop: 'Vul je cijfers online in',
    cijfersUrl: '/webinar/cijfers',
    slotTitel: 'Donderdag 10 december om 12:30 uur.',
    slotTekst: 'Online via Google Meet. 45 minuten, daarna tijd voor vragen. Aanmelden kost je een halve minuut.',
    fout: 'Aanmelden is niet gelukt. Probeer het opnieuw of stuur ons een bericht via WhatsApp.',
  },
};

/* Aanmelden gaat via een pop-up, net als de demo-aanvraag. Elke knop op de
   pagina opent dezelfde modal via een window-event. */
const WEBINAR_EVENT = 'gymops:open-webinar-form';
const openWebinarForm = (e) => { if (e) e.preventDefault(); if (typeof window !== 'undefined') window.dispatchEvent(new Event(WEBINAR_EVENT)); };

function WebinarFormModal() {
  const leeg = { name: '', gym: '', email: '', phone: '' };
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(leeg);
  const [status, setStatus] = useState('idle'); // idle | sending | done | error
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const close = () => setOpen(false);
  const F = WB.form;

  useEffect(() => {
    /* Na een geslaagde aanmelding blijft de bevestiging staan als iemand de pop-up opnieuw opent. */
    const on = () => { setStatus((st) => (st === 'done' ? st : 'idle')); setOpen(true); };
    window.addEventListener(WEBINAR_EVENT, on);
    return () => window.removeEventListener(WEBINAR_EVENT, on);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open]);

  if (!open) return null;

  const submit = async (e) => {
    e.preventDefault();
    if (status === 'sending') return;
    setStatus('sending');
    const name = form.name.trim();
    const parts = name.split(/\s+/);
    const firstName = parts.shift() || '';
    const lastName = parts.join(' ');
    /* Anders dan bij het demo-formulier tonen we hier wél een fout: iemand
       mag niet denken dat hij is aangemeld als de aanmelding niet aankwam. */
    try {
      if (!WEBINAR_WEBHOOK_URL) throw new Error('webhook ontbreekt');
      const res = await fetch(WEBINAR_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          first_name: firstName, last_name: lastName, full_name: name, name,
          email: form.email.trim(), phone: form.phone.trim(),
          gym_name: form.gym.trim(), company_name: form.gym.trim(),
          source: 'GymOps webinar', tags: 'webinar-aangemeld', tag: 'webinar-aangemeld',
          webinar: 'twee-banen-een-salaris', webinar_date: '2026-12-10',
          page: typeof window !== 'undefined' ? window.location.pathname : '',
        }),
      });
      if (!res.ok) throw new Error('status ' + res.status);
      setForm(leeg);
      setStatus('done');
    } catch (_) {
      setStatus('error');
    }
  };

  return (
    <div className="lead-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="lead-modal" role="dialog" aria-modal="true" aria-label="Aanmelden voor het webinar">
        <div className="lead-modal-head">
          <div className="lead-glow" />
          <div className="lead-dots" />
          <button type="button" className="lead-close" aria-label="Sluiten" onClick={close}>
            <Icon data-lucide="x" style={{ width: 17, height: 17 }}></Icon>
          </button>
          <div className="lead-chip"><Icon data-lucide="video" style={{ width: 22, height: 22, color: 'var(--mint-light)' }}></Icon></div>
          <div className="eyebrow eyebrow-dark lead-eyebrow" style={{ marginBottom: 10 }}>{F.eyebrow}</div>
          <div style={{ position: 'relative', fontSize: 'clamp(20px,5.2vw,24px)', fontWeight: 800, color: '#fff', letterSpacing: '-.025em', lineHeight: 1.12, paddingRight: 24 }}>{F.title}</div>
        </div>
        <div className="lead-modal-body">
          {status === 'done' ? (
            <div role="status" style={{ textAlign: 'center', padding: '10px 0 4px' }}>
              <div className="icon-chip" style={{ margin: '0 auto' }}><Icon data-lucide="check" style={{ width: 22, height: 22, color: 'var(--mint-deep)' }}></Icon></div>
              <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.025em', color: 'var(--ink)', marginTop: 16 }}>{F.klaarTitel}</div>
              <p style={{ fontSize: 15, lineHeight: 1.6, color: 'var(--fg2)', margin: '10px 0 20px' }}>{F.klaarTekst}</p>
              <a href={F.uitlegUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }}>{F.uitlegKnop}<Icon data-lucide="download"></Icon></a>
              <a href={F.cijfersUrl} className="btn btn-outline" style={{ width: '100%', justifyContent: 'center', marginTop: 10 }}>{F.cijfersKnop}<Icon data-lucide="calculator"></Icon></a>
              <button type="button" className="btn btn-outline" style={{ width: '100%', justifyContent: 'center', marginTop: 10 }} onClick={close}>Sluiten</button>
            </div>
          ) : (
            <React.Fragment>
              <p style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--fg3)', margin: '0 0 18px' }}>{F.sub}</p>
              <form onSubmit={submit}>
                <div className="lead-grid">
                  <div>
                    <label className="lead-label" htmlFor="wf-name">Naam *</label>
                    <input id="wf-name" className="lead-input" type="text" required placeholder="Voornaam Achternaam" value={form.name} onChange={set('name')} autoComplete="name" />
                  </div>
                  <div>
                    <label className="lead-label" htmlFor="wf-gym">Naam van je gym *</label>
                    <input id="wf-gym" className="lead-input" type="text" required placeholder="CrossFit Zuidlaren" value={form.gym} onChange={set('gym')} autoComplete="organization" />
                  </div>
                  <div>
                    <label className="lead-label" htmlFor="wf-email">E-mailadres *</label>
                    <input id="wf-email" className="lead-input" type="email" required placeholder="naam@email.nl" value={form.email} onChange={set('email')} autoComplete="email" />
                  </div>
                  <div>
                    <label className="lead-label" htmlFor="wf-phone">Telefoonnummer *</label>
                    <input id="wf-phone" className="lead-input" type="tel" required placeholder="06 12 34 56 78" value={form.phone} onChange={set('phone')} autoComplete="tel" />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', marginTop: 18 }} disabled={status === 'sending'}>
                  {status === 'sending' ? 'Versturen…' : <React.Fragment>{F.knop}<Icon data-lucide="arrow-right"></Icon></React.Fragment>}
                </button>
                {status === 'error' && <p role="alert" style={{ fontSize: 13.5, lineHeight: 1.5, color: 'var(--danger)', textAlign: 'center', margin: '12px 0 0' }}>{F.fout}</p>}
                <p className="lead-foot" style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--fg3)', textAlign: 'center', margin: '12px 0 0' }}>{F.voet}</p>
              </form>
            </React.Fragment>
          )}
        </div>
      </div>
    </div>
  );
}

/* Eén knop voor alle aanmeldplekken op de pagina. */
function WebinarCta({ m, style }) {
  return (
    <div data-reveal style={{ textAlign: 'center', marginTop: m ? 32 : 48, ...style }}>
      <a href="#aanmelden" onClick={openWebinarForm} className="btn btn-primary">{WB.form.knop}<Icon data-lucide="arrow-right"></Icon></a>
    </div>
  );
}

function Webinar() {
  useReveal();
  useLucide();
  const m = useIsMobile();
  const founders = GOP.overons.founders;
  const H = WB.hero;
  return (
    <React.Fragment>
      {/* Hero: de knop opent de aanmeld-pop-up */}
      <section style={{ position: 'relative', overflow: 'hidden', background: 'var(--ink)', color: '#fff' }}>
        <HeaderBg />
        <div style={{ position: 'absolute', top: -180, right: -120, width: 640, height: 640, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(16,185,129,.20), transparent 62%)', filter: 'blur(20px)', pointerEvents: 'none' }} />
        <div className="wrap" style={{ position: 'relative', paddingTop: m ? 124 : 160, paddingBottom: m ? 64 : 104, textAlign: 'center' }}>
          <div className="eyebrow eyebrow-dark" data-reveal style={{ marginBottom: 18 }}>{H.eyebrow}</div>
          <h1 data-reveal style={{ fontSize: 'clamp(40px,6vw,76px)', fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1.04, color: '#fff', maxWidth: 920, margin: '0 auto' }}>
            {H.title} <span style={{ color: 'var(--mint-light)' }}>{H.accent}</span>
          </h1>
          <p data-reveal style={{ fontSize: m ? 17 : 19, lineHeight: 1.6, color: 'rgba(255,255,255,.74)', maxWidth: 600, margin: '22px auto 0' }}>{H.sub}</p>
          <p data-reveal style={{ fontSize: m ? 16 : 18, lineHeight: 1.55, color: '#fff', fontWeight: 600, maxWidth: 600, margin: '14px auto 0' }}>{H.brug}</p>
          <ul data-reveal style={{ listStyle: 'none', margin: m ? '28px auto 0' : '32px auto 0', padding: 0, display: 'flex', flexDirection: m ? 'column' : 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: m ? 12 : '12px 32px' }}>
            {H.feiten.map((f, i) => (
              <li key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 16, fontWeight: 600, color: '#fff' }}>
                <Icon data-lucide={f.icon} style={{ width: 20, height: 20, color: 'var(--mint-light)', flexShrink: 0 }}></Icon>{f.label}
              </li>
            ))}
          </ul>
          <div data-reveal style={{ marginTop: m ? 32 : 40 }}>
            <a href="#aanmelden" onClick={openWebinarForm} className="btn btn-primary">{WB.form.knop}<Icon data-lucide="arrow-right"></Icon></a>
          </div>
        </div>
      </section>

      {/* Herken je dit */}
      <section className="section" style={m ? { padding: '64px 0' } : undefined}>
        <div className="wrap">
          <SectionHead eyebrow={WB.herken.eyebrow} title={WB.herken.title} max={720} />
          <div data-reveal-stagger style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : '1fr 1fr', gap: m ? 14 : 20, marginTop: m ? 30 : 48 }}>
            {WB.herken.items.map((it, i) => (
              <div key={i} className="card" style={{ padding: m ? 22 : 28, display: 'flex', gap: 18, alignItems: 'flex-start', transitionDelay: (i * 0.08) + 's' }}>
                <div className="icon-chip"><Icon data-lucide={it.icon} style={{ width: 22, height: 22, color: 'var(--mint-deep)' }}></Icon></div>
                <div>
                  <h3 style={{ fontSize: 19, fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.25, color: 'var(--ink)', margin: 0 }}>{it.title}</h3>
                  <p style={{ fontSize: 15, lineHeight: 1.6, color: 'var(--fg3)', marginTop: 8 }}>{it.body}</p>
                </div>
              </div>
            ))}
          </div>
          <WebinarCta m={m} />
        </div>
      </section>

      {/* Drie getallen */}
      <section className="section section-soft" style={m ? { padding: '64px 0' } : undefined}>
        <div className="wrap">
          <SectionHead eyebrow={WB.getallen.eyebrow} title={WB.getallen.title} sub={WB.getallen.sub} max={720} />
          <div data-reveal-stagger style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : 'repeat(3, 1fr)', gap: m ? 14 : 20, marginTop: m ? 30 : 48 }}>
            {WB.getallen.items.map((it, i) => (
              <div key={i} className="card" style={{ padding: m ? 22 : 28, transitionDelay: (i * 0.08) + 's' }}>
                <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--mint-deep)' }}>Getal {it.num}</div>
                <h3 style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.2, color: 'var(--ink)', marginTop: 10 }}>{it.title}</h3>
                <p style={{ fontSize: 15, lineHeight: 1.6, color: 'var(--fg3)', marginTop: 10 }}>{it.body}</p>
              </div>
            ))}
          </div>
          <WebinarCta m={m} />
        </div>
      </section>

      {/* Kom voorbereid */}
      <section className="section" style={m ? { padding: '64px 0' } : undefined}>
        <div className="wrap">
          <div style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : '1fr 1fr', gap: m ? 28 : 64, alignItems: 'center' }}>
            <div data-reveal>
              <div className="eyebrow" style={{ marginBottom: 16 }}>{WB.voorbereiding.eyebrow}</div>
              <h2 style={{ fontSize: 'clamp(26px,3.2vw,40px)', fontWeight: 800, letterSpacing: '-.025em', color: 'var(--ink)' }}>{WB.voorbereiding.title}</h2>
              <p style={{ fontSize: 17, lineHeight: 1.65, color: 'var(--fg2)', marginTop: 18 }}>{WB.voorbereiding.body}</p>
              <div style={{ marginTop: 28 }}>
                <a href="#aanmelden" onClick={openWebinarForm} className="btn btn-primary">{WB.form.knop}<Icon data-lucide="arrow-right"></Icon></a>
              </div>
            </div>
            <div data-reveal className="card" style={{ padding: m ? '26px 22px' : '34px 36px', border: '2px solid var(--mint)' }}>
              <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-.02em', color: 'var(--ink)' }}>{WB.voorbereiding.kop}</div>
              <ul style={{ listStyle: 'none', margin: '18px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
                {WB.voorbereiding.punten.map((pt, i) => (
                  <li key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 15.5, lineHeight: 1.5, color: 'var(--fg2)' }}>
                    <Icon data-lucide="check" style={{ width: 18, height: 18, color: 'var(--mint)', flexShrink: 0, marginTop: 3 }}></Icon>{pt}
                  </li>
                ))}
              </ul>
              <p style={{ fontSize: 13.5, lineHeight: 1.5, color: 'var(--fg3)', margin: '18px 0 0', paddingTop: 16, borderTop: '1px solid var(--border)' }}>{WB.voorbereiding.voet}</p>
            </div>
          </div>
        </div>
      </section>

      {/* De route in vier stappen */}
      <section className="section section-dark" style={m ? { padding: '64px 0' } : undefined}>
        <div className="wrap">
          <SectionHead eyebrow={WB.route.eyebrow} title={WB.route.title} dark max={720} />
          <div data-reveal-stagger style={{ display: 'grid', gridTemplateColumns: m ? '1fr 1fr' : 'repeat(4, 1fr)', gap: m ? 12 : 20, marginTop: m ? 30 : 48 }}>
            {WB.route.items.map((it, i) => (
              <div key={i} style={{ padding: m ? 18 : 26, borderRadius: 20, transitionDelay: (i * 0.08) + 's',
                background: i === 3 ? 'var(--mint-deep)' : 'var(--surface-dark-2)', border: '1px solid var(--border-on-dark)' }}>
                <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1, color: i === 3 ? '#fff' : 'var(--mint-light)', fontVariantNumeric: 'tabular-nums' }}>{it.num}</div>
                <h3 style={{ fontSize: m ? 17 : 20, fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.2, color: '#fff', marginTop: 14 }}>{it.title}</h3>
                <p style={{ fontSize: 14.5, lineHeight: 1.55, color: i === 3 ? 'rgba(255,255,255,.88)' : 'rgba(255,255,255,.66)', marginTop: 8 }}>{it.body}</p>
              </div>
            ))}
          </div>
          <p data-reveal style={{ fontSize: 17, lineHeight: 1.6, color: 'rgba(255,255,255,.78)', maxWidth: 720, margin: m ? '28px auto 0' : '40px auto 0', textAlign: 'center' }}>{WB.route.voet}</p>
          <WebinarCta m={m} style={{ marginTop: m ? 28 : 36 }} />
        </div>
      </section>

      {/* Wie wij zijn */}
      <section className="section" style={m ? { padding: '64px 0' } : undefined}>
        <div className="wrap">
          <SectionHead eyebrow={WB.wie.eyebrow} title={WB.wie.title} sub={WB.wie.body} max={720} />
          <div data-reveal-stagger style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : '1fr 1fr', gap: m ? 14 : 20, marginTop: m ? 30 : 48, maxWidth: 900, marginLeft: 'auto', marginRight: 'auto' }}>
            {founders.map((f, i) => (
              <div key={i} className="card" style={{ overflow: 'hidden', display: 'flex', alignItems: 'center', gap: 18, padding: 18, transitionDelay: (i * 0.08) + 's' }}>
                <img src={GO.A + f.photo} alt={f.name} style={{ width: 92, height: 92, borderRadius: 18, objectFit: 'cover', flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 19, fontWeight: 800, letterSpacing: '-.02em', color: 'var(--ink)' }}>{f.name}</div>
                  <div style={{ fontSize: 13.5, color: 'var(--fg3)', marginTop: 3 }}>{f.role}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Afsluitende oproep */}
      <section style={{ background: '#fff', padding: m ? '0 0 72px' : '0 0 96px' }}>
        <div className="wrap">
          <div data-reveal style={{ position: 'relative', overflow: 'hidden', background: 'var(--ink)', borderRadius: 28, padding: m ? '48px 24px' : '72px 48px', textAlign: 'center' }}>
            <div style={{ position: 'absolute', bottom: -160, left: '50%', transform: 'translateX(-50%)', width: 640, height: 400, borderRadius: '50%', background: 'radial-gradient(circle, rgba(16,185,129,.28), transparent 60%)', filter: 'blur(20px)', pointerEvents: 'none' }} />
            <div className="eyebrow eyebrow-dark" style={{ position: 'relative', marginBottom: 14 }}>{WB.hero.eyebrow}</div>
            <h2 style={{ position: 'relative', fontSize: 'clamp(28px,3.6vw,46px)', fontWeight: 800, letterSpacing: '-.03em', color: '#fff', maxWidth: 680, margin: '0 auto' }}>{WB.form.slotTitel}</h2>
            <p style={{ position: 'relative', fontSize: 18, color: 'rgba(255,255,255,.7)', maxWidth: 520, margin: '18px auto 0' }}>{WB.form.slotTekst}</p>
            <div style={{ position: 'relative', marginTop: 32 }}>
              <a href="#aanmelden" onClick={openWebinarForm} className="btn btn-primary">{WB.form.knop}<Icon data-lucide="arrow-right"></Icon></a>
            </div>
          </div>
        </div>
      </section>
    </React.Fragment>
  );
}

function WebinarPage() { return (<React.Fragment><Nav /><Webinar /><CtaFooter noCta /><WebinarFormModal /></React.Fragment>); }

/* ============================ Webinar: cijfers invullen ============================ */
/* Invulpagina bij het webinar, op /webinar/cijfers. Vervangt het invulblad uit
   de pdf: deelnemers vullen hun zeven cijfers in en zien hun drie getallen
   bij elke toetsaanslag meerekenen.
   Bewust zonder formulier, opslag of verzending: alles blijft in de browser
   en is weg na verversen. De rekenregels en de voorbeeldcijfers staan in
   lib/webinar-cijfers.ts. De koppen en omschrijvingen van de drie getallen
   komen uit WB.getallen, zodat deze pagina en /webinar gelijk blijven. */
const WC = {
  hero: {
    eyebrow: 'Webinar · donderdag 10 december, 12:30 uur',
    title: 'Vul je zeven cijfers in',
    sub: 'In het webinar Twee banen, één salaris reken je mee met de cijfers van je eigen gym. Vul ze hier in en je ziet direct je drie getallen.',
    prive: 'Je cijfers rekenen alleen in je eigen browser. Ze worden niet verstuurd en niet opgeslagen.',
  },
  afspraken: {
    kop: 'Drie afspraken vooraf',
    punten: [
      'Reken per maand en neem het gemiddelde van de laatste drie maanden.',
      'Van week naar maand: vermenigvuldig met 4,33.',
      'Alle bedragen exclusief btw.',
    ],
    voet: 'Je hebt geen perfecte administratie nodig. Een eerlijke schatting is genoeg.',
  },
  salaris: {
    vormen: [
      { vorm: 'Heb je een bv:', tekst: 'vul de managementfee in die naar je persoonlijke holding gaat.' },
      { vorm: 'Heb je een eenmanszaak of vof:', tekst: 'vul al je privé-opnames in. Tel de laatste drie maanden op en deel door drie. Betaalt je zaak ook jouw belasting? Tel die erbij.' },
    ],
    kader: 'Reken met een bedrag dat past bij wat je verdient. Neem je te veel op, dan zakt je eigen vermogen. Twijfel je? Vraag het je boekhouder.',
    nadruk: 'Dit is je operationele loon: wat je krijgt voor het werk dat je in de gym doet. Het is geen winst. Winst krijg je als eigenaar, voor het risico dat je loopt.',
  },
  uren: {
    kop: 'Je uren: per week of per maand',
    sub: 'Vul je uren per week in, dan rekenen wij ze om naar per maand (keer 4,33). Heb je ze al per maand, zoals op het invulblad? Kies dan per maand.',
    week: 'Per week',
    maand: 'Per maand',
    eenheidWeek: 'uur per week',
    lessen: 'De uren dat je zelf les geeft.',
    eromheen: 'Het rooster, de appjes, de administratie en het schoonmaken.',
    veel: 'Samen is dat meer dan 80 uur per week. Heb je je uren per maand? Kies dan hierboven per maand.',
  },
  voorbeelden: {
    kop: 'Eerst een voorbeeld zien?',
    sub: 'Kies een voorbeeld, dan vullen we alle vakken in. Typ daarna je eigen cijfers eroverheen.',
    leeg: 'Alles leegmaken',
    geladen: 'Dit is het voorbeeld',
    vervang: 'Typ je eigen cijfers om het te vervangen.',
  },
  ladder: {
    kop: 'Waar staat jouw uurloon op de urenladder?',
    sub: 'Zoveel kost een uur ongeveer als een ander het doet. Je uurloon uit getal 1 staat ertussen.',
    perUur: 'per uur',
    jij: 'Jouw uurloon',
    voorbeeld: 'Uurloon in het voorbeeld',
    voorbeeldZin: 'Het uurloon in het voorbeeld',
    weg: 'Niet meer zelf doen',
    onderLadder: 'staat onder de onderste trede. Elk uur dat een ander overneemt, kost meer dan dit uur.',
    opTrede: 'staat op de trede',
    daaronder: 'Alles daaronder doe je niet meer zelf.',
    regels: [
      'Alles wat onder jouw uurloon staat, doe je niet meer zelf.',
      'Geef je een uur weg? Doe er dan een uur van een hogere trede voor terug. Een lesuur weg, een verkoopuur terug.',
    ],
  },
  chip: { eigen: 'Jouw cijfer', voorbeeld: 'Voorbeeld' },
  voorbeeldHint: 'Dit is een voorbeeld. Vul nog in:',
  uurloon: {
    nul: 'Je uren zijn samen 0. Vul je uren in, dan zie je je uurloon.',
  },
  omzet: {
    nul: 'Je aantal lessen is 0. Vul je lessen in, dan zie je je omzet per les.',
  },
  vervangen: {
    uren: 'Dit getal rekent ook met je uren uit cijfer 2.',
    lessen: 'Jouw lessen',
    eromheen: 'Het werk eromheen',
    geenSalaris: 'Vul cijfer 1 in, dan zie je het verschil met wat je jezelf betaalt.',
    tot: 'tot',
    zzp: 'Met zzp’ers: het gunstigste geval',
    zzpUitleg: 'Je betaalt alleen de uren zelf. Geen voorbereiding, openen, sluiten of overleg.',
    dienst: 'In loondienst',
    dienstUitleg: 'Je betaalt een contract. Daarin zitten ook de uren die niet op het rooster staan.',
    contract: 'contract van',
    perWeek: 'uur per week',
    ongeveer: 'ongeveer',
    aanname: 'Zo rekenen we. Zzp: een les telt als één uur en het werk eromheen kost hetzelfde bedrag als een les. Loondienst: 28 lesuren per week is een contract van 40 uur en kost ongeveer € 4.500 per maand. 24 uur werk eromheen is een contract van 30 uur en kost ongeveer € 3.500 per maand, met werkgeverslasten.',
  },
  waarde: {
    label: 'Extra',
    kop: 'Wat is je gym waard?',
    sub: 'Als eigenaar krijg je twee dingen. Loon voor het werk dat je in de gym doet, en winst voor het risico dat je loopt. Van je winst gaat daarom eerst af wat het kost om jou te vervangen. Wat dan overblijft, bepaalt de waarde van je gym.',
    ongeveer: 'ongeveer',
    winstJaar: 'Winst per jaar',
    vervangenJaar: 'Jou vervangen per jaar',
    over: 'Blijft over voor de eigenaar',
    drie: 'Drie keer wat overblijft',
    vast: 'Inventaris en goodwill',
    niets: 'niets',
    nietsOver: 'Na het vervangen van de eigenaar blijft er niets over. De waarde zit dan alleen in de inventaris en de goodwill.',
    welOver: 'Wat overblijft, is de beloning voor het risico van de eigenaar: ruimte voor dividend en een buffer in de zaak. Blijft er niets over, dan kun je net zo goed in loondienst gaan werken.',
    aanname: 'Zo rekenen we: winst per jaar min wat het kost om jou te vervangen (getal 3, keer twaalf). De waarde is ongeveer drie keer wat overblijft, plus inventaris (ongeveer € 25.000) en goodwill (€ 10.000 tot € 20.000). Het is een schatting, geen taxatie.',
  },
  later: {
    kop: 'Nog twee cijfers',
    sub: 'Deze twee tellen niet mee in de drie getallen. Vul ze wel in, dan heb je ze bij de hand tijdens het webinar.',
    nootKop: 'Ook handig om te weten:',
    noot: 'hoeveel leden nog op een oud tarief zitten en wanneer je prijs voor het laatst omhoog ging.',
  },
  samen: {
    kop: 'Je drie getallen op een rij',
    nul: 'Nog niet te berekenen',
    tip: 'Wil je je cijfers bewaren? Maak een schermafbeelding. Na het verversen van de pagina zijn ze weg.',
  },
  papier: { vraag: 'Liever op papier?', link: 'Download de PDF' },
};

const wcVeld = (key) => CIJFER_VELDEN.find((v) => v.key === key);
/* "a", "a en b", "a, b en c" */
const wcOpsomming = (items) => (items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' en ' + items[items.length - 1]);
const wcUren = (n) => invoerGetal(n, false) + ' uur';

/* Eén invulvak: nummer en titel uit de pdf, korte uitleg, voorbeeldcijfer als
   grijze placeholder. Tekstveld met een numeriek toetsenbord en een eigen
   lezer, omdat type="number" "2.400" als 2,4 kan lezen. */
function WcVeld({ veld, waarde, onChange, children, eenheid, uitleg, voorbeeldGetal, onder }) {
  const n = leesGetal(waarde);
  const fout = n !== null && Number.isNaN(n);
  const id = 'wc-' + veld.key;
  const voorbeeld = invoerGetal(voorbeeldGetal ?? VOORBEELD[veld.key], veld.euro);
  return (
    <div>
      <label className="wc-veld-label" htmlFor={id}><span className="wc-nr" aria-hidden="true">{veld.nr || '+'}</span><span>{veld.label}</span></label>
      <p className="wc-uitleg" id={id + '-uitleg'}>{uitleg ?? veld.uitleg}</p>
      {children}
      <div className={'wc-invoer' + (fout ? ' is-fout' : '')}>
        {veld.euro && <span className="wc-euro" aria-hidden="true">€</span>}
        <input id={id} type="text" inputMode="decimal" autoComplete="off" autoCorrect="off" spellCheck={false}
          placeholder={'bijv. ' + voorbeeld} value={waarde} onChange={onChange}
          aria-describedby={id + '-uitleg ' + id + '-eenheid'} aria-invalid={fout || undefined} />
        <span className="wc-eenheid" id={id + '-eenheid'}>{eenheid ?? veld.eenheid}</span>
      </div>
      {fout && <p className="wc-fout" role="alert">Dit lezen we niet als getal. Typ alleen cijfers, bijvoorbeeld {voorbeeld}.</p>}
      {!fout && onder}
    </div>
  );
}

/* Uitkomst onder de invulvakken. Zolang een benodigd vak leeg is, staat hier
   het voorbeeld, met het label Voorbeeld en de vakken die nog ontbreken. */
function WcUitkomst({ eigen, ontbreekt, voet, voorbeeldNaam, children }) {
  /* Een ingeladen voorbeeld vult alle vakken, maar is niet het cijfer van de bezoeker. */
  const echt = eigen && !voorbeeldNaam;
  return (
    <div className={'wc-uitkomst' + (echt ? ' is-eigen' : '')}>
      <span className={'wc-chip ' + (echt ? 'wc-chip-eigen' : 'wc-chip-voorbeeld')}>{echt ? WC.chip.eigen : WC.chip.voorbeeld}</span>
      {children}
      {!eigen && <p className="wc-hint">{WC.voorbeeldHint} <strong>{wcOpsomming(ontbreekt.map((k) => wcVeld(k).kort))}</strong>.</p>}
      {eigen && voorbeeldNaam && <p className="wc-hint">{WC.voorbeelden.geladen} <strong>{voorbeeldNaam}</strong>. {WC.voorbeelden.vervang}</p>}
      {voet}
    </div>
  );
}

function WcBlokKop({ getal }) {
  return (
    <div className="wc-blok-kop">
      <div className="wc-getal">Getal {getal.num}</div>
      <h2>{getal.title}</h2>
      <p>{getal.body}</p>
    </div>
  );
}

/* Jou vervangen naast wat je jezelf betaalt (cijfer 1). */
function wcVergelijk(laag, hoog, salaris, eigen) {
  const vLaag = Math.round(laag - salaris);
  const vHoog = Math.round(hoog - salaris);
  const begin = eigen
    ? 'Je betaalt jezelf ' + invoerBedrag(salaris) + ' per maand. Jou vervangen kost '
    : 'In het voorbeeld betaalt de eigenaar zichzelf ' + invoerBedrag(salaris) + ' per maand. Vervangen kost ';
  const draait = (eigen ? 'Je gym draait' : 'Die gym draait') + ' op uren die niemand betaalt.';
  /* Beide gevallen duurder dan wat de eigenaar zichzelf betaalt. */
  if (vLaag > 0) return begin + (vLaag === vHoog ? bedrag(vLaag) : bedrag(vLaag) + ' tot ' + bedrag(vHoog)) + ' meer. ' + draait;
  /* Alleen loondienst is duurder. */
  if (vHoog > 0) return begin + 'met zzp’ers niet meer, in loondienst ' + bedrag(vHoog) + ' meer.';
  if (vHoog === 0 && vLaag === 0) return begin + 'evenveel.';
  return begin + 'in beide gevallen niet meer.';
}

function WebinarCijfers() {
  useLucide();
  const [invoer, setInvoer] = useState(LEGE_INVOER);
  /* De twee urenvakken: per week (standaard, wij rekenen om) of per maand. */
  const [urenPer, setUrenPer] = useState('week');
  /* Naam van het ingeladen voorbeeld. Weg zodra de bezoeker zelf iets typt. */
  const [geladen, setGeladen] = useState(null);
  const zet = (key) => (e) => { const tekst = e.target.value; setGeladen(null); setInvoer((oud) => ({ ...oud, [key]: tekst })); };
  const vak = (key, extra) => <WcVeld veld={wcVeld(key)} waarde={invoer[key]} onChange={zet(key)}>{extra}</WcVeld>;
  const laad = (vb) => { setInvoer(vb.invoer); setUrenPer(vb.urenPer); setGeladen(vb.naam); };
  const maakLeeg = () => { setInvoer(LEGE_INVOER); setGeladen(null); };
  const G = WB.getallen.items;

  const perWeek = urenPer === 'week';
  const omzetten = perWeek ? { urenLessen: naarMaand, urenEromheen: naarMaand } : undefined;
  /* Urenvak: per week met de omgerekende maand eronder, of per maand zoals op het invulblad. */
  const weekUren = ['urenLessen', 'urenEromheen'].map((k) => leesGetal(invoer[k])).map((x) => (x !== null && !Number.isNaN(x) ? x : 0));
  /* Samen te veel voor één week: dan zijn het waarschijnlijk maandgetallen van het invulblad. */
  const teVeel = perWeek && weekUren[0] + weekUren[1] > MAX_UREN_PER_WEEK;
  const urenVak = (key) => {
    const n = leesGetal(invoer[key]);
    const geldig = n !== null && !Number.isNaN(n);
    /* De waarschuwing staat één keer: bij het onderste urenvak dat is ingevuld. */
    const waarschuw = teVeel && (key === 'urenEromheen' ? weekUren[1] > 0 : weekUren[1] === 0);
    const onder = perWeek && geldig ? (
      <React.Fragment>
        <p className="wc-omgerekend" aria-live="polite">= {wcUren(naarMaand(n))} per maand</p>
        {waarschuw && <p className="wc-let-op" role="alert">{WC.uren.veel}</p>}
      </React.Fragment>
    ) : null;
    return (
      <WcVeld veld={wcVeld(key)} waarde={invoer[key]} onChange={zet(key)}
        eenheid={perWeek ? WC.uren.eenheidWeek : undefined}
        uitleg={perWeek ? (key === 'urenLessen' ? WC.uren.lessen : WC.uren.eromheen) : undefined}
        voorbeeldGetal={perWeek ? VOORBEELD_WEEK[key] : undefined} onder={onder} />
    );
  };

  /* Per getal: je eigen cijfers als alle benodigde vakken gevuld zijn, anders het voorbeeld. */
  const u = kies(invoer, NODIG.uurloon, omzetten);
  const uur = uurloon(u.c);
  const o = kies(invoer, NODIG.omzetPerLes);
  const les = omzetPerLes(o.c);
  const v = kies(invoer, NODIG.vervangen, omzetten);
  const verv = jouVervangen(v.c);
  /* Bandbreedte: zzp is het gunstigste geval, loondienst het andere uiterste. */
  const dienst = jouVervangenLoondienst(v.c);
  const vervLaag = Math.min(verv.totaal, dienst.totaal);
  const vervHoog = Math.max(verv.totaal, dienst.totaal);
  const vervBereik = vervLaag === vervHoog ? bedrag(vervLaag) : bedrag(vervLaag) + ' ' + WC.vervangen.tot + ' ' + bedrag(vervHoog);
  /* Extra: de waarde van de gym. Rekent met de winst en de bandbreedte van getal 3. */
  const w = kies(invoer, NODIG.waarde, omzetten);
  const wZzp = jouVervangen(w.c).totaal;
  const wDienst = jouVervangenLoondienst(w.c).totaal;
  const gym = waardeVanDeGym(w.c.winst, Math.min(wZzp, wDienst), Math.max(wZzp, wDienst));
  const tot = (a, b) => (a === b ? bedrag(a) : bedrag(a) + ' ' + WC.vervangen.tot + ' ' + bedrag(b));
  const gymOver = gym.overHoog <= 0 ? WC.waarde.niets
    : gym.overLaag <= 0 ? WC.waarde.niets + ' ' + WC.vervangen.tot + ' ' + bedrag(gym.overHoog)
    : tot(gym.overLaag, gym.overHoog);
  const gymDrie = gym.overHoog <= 0 ? WC.waarde.niets
    : gym.overLaag <= 0 ? WC.waarde.niets + ' ' + WC.vervangen.tot + ' ' + bedrag(WAARDE.factor * gym.overHoog)
    : tot(WAARDE.factor * gym.overLaag, WAARDE.factor * gym.overHoog);
  const eigenSalaris = leesGetal(invoer.salaris);
  const salaris = !v.eigen ? VOORBEELD.salaris : (eigenSalaris !== null && !Number.isNaN(eigenSalaris) ? eigenSalaris : null);

  /* De urenladder: op welke trede staat het uurloon uit getal 1? */
  const uEcht = u.eigen && !geladen;
  const trede = uur.perUur === null ? null : tredeVan(uur.perUur);
  const ladderWie = uEcht ? WC.ladder.jij : WC.ladder.voorbeeld;
  const ladderZin = uEcht ? WC.ladder.jij : WC.ladder.voorbeeldZin;
  const ladderTekst = trede === null ? null
    : trede === -1 ? ladderZin + ' ' + WC.ladder.onderLadder
    : ladderZin + ' ' + WC.ladder.opTrede + ' "' + URENLADDER[trede].label + '".' + (trede < URENLADDER.length - 1 ? ' ' + WC.ladder.daaronder : '');

  /* Een ingeladen voorbeeld telt niet als eigen cijfer. */
  const samen = [
    { titel: G[0].title, eigen: u.eigen && !geladen, waarde: uur.perUur === null ? null : bedrag(uur.perUur, 2), eenheid: 'per uur' },
    { titel: G[1].title, eigen: o.eigen && !geladen, waarde: les.perLes === null ? null : bedrag(les.perLes, 2), eenheid: 'per les' },
    { titel: G[2].title, eigen: v.eigen && !geladen, waarde: vervBereik, eenheid: 'per maand', lang: vervLaag !== vervHoog },
  ];

  return (
    <React.Fragment>
      <section className="wc-hero">
        <HeaderBg />
        <div className="wc-hero-in">
          <div className="eyebrow eyebrow-dark">{WC.hero.eyebrow}</div>
          <h1>{WC.hero.title}</h1>
          <p className="wc-hero-sub">{WC.hero.sub}</p>
          <p className="wc-prive"><Icon data-lucide="lock" aria-hidden="true"></Icon><span>{WC.hero.prive}</span></p>
        </div>
      </section>

      <section className="wc-main">
        <div className="wc-kolom">
          <div className="card wc-afspraken">
            <div className="wc-afspraken-kop">{WC.afspraken.kop}</div>
            <ul>
              {WC.afspraken.punten.map((pt, i) => (
                <li key={i}><Icon data-lucide="check" aria-hidden="true"></Icon><span>{pt}</span></li>
              ))}
            </ul>
            <p>{WC.afspraken.voet}</p>
          </div>

          {/* Voorbeelden: vullen alle vakken in één keer in */}
          <div className="card wc-voorbeelden">
            <div className="wc-afspraken-kop">{WC.voorbeelden.kop}</div>
            <p className="wc-uitleg">{WC.voorbeelden.sub}</p>
            <div className="wc-voorbeeld-knoppen">
              {VOORBEELDEN.map((vb) => (
                <button key={vb.id} type="button" className={'wc-voorbeeld-knop' + (geladen === vb.naam ? ' is-aan' : '')}
                  aria-pressed={geladen === vb.naam} onClick={() => laad(vb)}>
                  <strong>{vb.naam}</strong><span>{vb.omschrijving}</span>
                </button>
              ))}
            </div>
            <button type="button" className="wc-leeg" onClick={maakLeeg}>{WC.voorbeelden.leeg}</button>
          </div>

          {/* Getal 1: jouw uurloon = cijfer 1 gedeeld door cijfer 2 (lessen plus werk eromheen) */}
          <div className="card wc-blok">
            <WcBlokKop getal={G[0]} />
            <div className="wc-velden">
              {vak('salaris', (
                <div className="wc-vormen">
                  <ul>
                    {WC.salaris.vormen.map((s, i) => <li key={i}><strong>{s.vorm}</strong> {s.tekst}</li>)}
                  </ul>
                  <p>{WC.salaris.kader}</p>
                  <p>{WC.salaris.nadruk}</p>
                </div>
              ))}
              <div className="wc-schakel-blok">
                <div className="wc-schakel-kop">{WC.uren.kop}</div>
                <p className="wc-uitleg">{WC.uren.sub}</p>
                <div className="wc-schakel" role="group" aria-label="Uren per week of per maand invullen">
                  <button type="button" className={perWeek ? 'is-aan' : ''} aria-pressed={perWeek} onClick={() => setUrenPer('week')}>{WC.uren.week}</button>
                  <button type="button" className={!perWeek ? 'is-aan' : ''} aria-pressed={!perWeek} onClick={() => setUrenPer('maand')}>{WC.uren.maand}</button>
                </div>
              </div>
              {urenVak('urenLessen')}
              {urenVak('urenEromheen')}
            </div>
            <WcUitkomst eigen={u.eigen} ontbreekt={u.ontbreekt} voorbeeldNaam={geladen}>
              {uur.perUur === null ? <p className="wc-nul">{WC.uurloon.nul}</p> : (
                <React.Fragment>
                  <div className="wc-waarde" aria-live="polite">{bedrag(uur.perUur, 2)} <small>per uur</small></div>
                  <p className="wc-som">{invoerBedrag(u.c.salaris)} ÷ {wcUren(uur.uren)} ({invoerGetal(u.c.urenLessen, false)} + {invoerGetal(u.c.urenEromheen, false)})</p>
                </React.Fragment>
              )}
            </WcUitkomst>
          </div>

          {/* Getal 2: omzet per les = cijfer 3 gedeeld door cijfer 4 */}
          <div className="card wc-blok">
            <WcBlokKop getal={G[1]} />
            <div className="wc-velden">
              {vak('omzet')}
              {vak('lessen')}
            </div>
            <WcUitkomst eigen={o.eigen} ontbreekt={o.ontbreekt} voorbeeldNaam={geladen}>
              {les.perLes === null ? <p className="wc-nul">{WC.omzet.nul}</p> : (
                <React.Fragment>
                  <div className="wc-waarde" aria-live="polite">{bedrag(les.perLes, 2)} <small>per les</small></div>
                  <p className="wc-som">{invoerBedrag(o.c.omzet)} ÷ {invoerGetal(o.c.lessen, false)} lessen</p>
                </React.Fragment>
              )}
            </WcUitkomst>
          </div>

          {/* Getal 3: jou vervangen = (uren lessen + uren werk eromheen) keer cijfer 5 */}
          <div className="card wc-blok">
            <WcBlokKop getal={G[2]} />
            <div className="wc-velden">
              {vak('coachPerLes', <p className="wc-uitleg">{WC.vervangen.uren}</p>)}
            </div>
            <WcUitkomst eigen={v.eigen} ontbreekt={v.ontbreekt} voorbeeldNaam={geladen} voet={<p className="wc-aanname">{WC.vervangen.aanname}</p>}>
              <div className="wc-waarde" aria-live="polite">
                {vervLaag === vervHoog ? bedrag(vervLaag) : <React.Fragment>{bedrag(vervLaag)} <small>{WC.vervangen.tot}</small> {bedrag(vervHoog)}</React.Fragment>} <small>per maand</small>
              </div>
              <div className="wc-scenario">
                <div className="wc-scenario-kop"><span>{WC.vervangen.zzp}</span><strong>{bedrag(verv.totaal)}</strong></div>
                <p className="wc-scenario-uitleg">{WC.vervangen.zzpUitleg}</p>
                <dl className="wc-regels">
                  <div><dt>{WC.vervangen.lessen}</dt><dd>{wcUren(v.c.urenLessen)} × {invoerBedrag(v.c.coachPerLes)} = {bedrag(verv.lessen)}</dd></div>
                  <div><dt>{WC.vervangen.eromheen}</dt><dd>{wcUren(v.c.urenEromheen)} × {invoerBedrag(v.c.coachPerLes)} = {bedrag(verv.eromheen)}</dd></div>
                </dl>
              </div>
              <div className="wc-scenario">
                <div className="wc-scenario-kop"><span>{WC.vervangen.dienst}</span><strong>{bedrag(dienst.totaal)}</strong></div>
                <p className="wc-scenario-uitleg">{WC.vervangen.dienstUitleg}</p>
                <dl className="wc-regels">
                  <div><dt>{WC.vervangen.lessen}</dt><dd>{WC.vervangen.contract} {dienst.contractLessen} {WC.vervangen.perWeek}: {WC.vervangen.ongeveer} {bedrag(dienst.lessen)}</dd></div>
                  <div><dt>{WC.vervangen.eromheen}</dt><dd>{WC.vervangen.contract} {dienst.contractEromheen} {WC.vervangen.perWeek}: {WC.vervangen.ongeveer} {bedrag(dienst.eromheen)}</dd></div>
                </dl>
              </div>
              <p className="wc-vergelijk">{salaris === null ? WC.vervangen.geenSalaris : wcVergelijk(vervLaag, vervHoog, salaris, v.eigen && !geladen)}</p>
            </WcUitkomst>
          </div>

          {/* Extra: wat is de gym waard? Winst min jou vervangen, keer drie, plus inventaris en goodwill */}
          <div className="card wc-blok">
            <div className="wc-blok-kop">
              <div className="wc-getal">{WC.waarde.label}</div>
              <h2>{WC.waarde.kop}</h2>
              <p>{WC.waarde.sub}</p>
            </div>
            <div className="wc-velden">
              {vak('winst')}
            </div>
            <WcUitkomst eigen={w.eigen} ontbreekt={w.ontbreekt} voorbeeldNaam={geladen} voet={<p className="wc-aanname">{WC.waarde.aanname}</p>}>
              <div className="wc-waarde" aria-live="polite">
                <small>{WC.waarde.ongeveer}</small> {gym.waardeLaag === gym.waardeHoog ? bedrag(gym.waardeLaag) : <React.Fragment>{bedrag(gym.waardeLaag)} <small>{WC.vervangen.tot}</small> {bedrag(gym.waardeHoog)}</React.Fragment>}
              </div>
              <dl className="wc-regels">
                <div><dt>{WC.waarde.winstJaar}</dt><dd>{invoerBedrag(w.c.winst)} × 12 = {bedrag(gym.winstJaar)}</dd></div>
                <div><dt>{WC.waarde.vervangenJaar}</dt><dd>{tot(gym.vervangenLaagJaar, gym.vervangenHoogJaar)}</dd></div>
                <div><dt>{WC.waarde.over}</dt><dd>{gymOver}</dd></div>
                <div><dt>{WC.waarde.drie}</dt><dd>{gymDrie}</dd></div>
                <div><dt>{WC.waarde.vast}</dt><dd>{tot(WAARDE.inventaris + WAARDE.goodwillVan, WAARDE.inventaris + WAARDE.goodwillTot)}</dd></div>
              </dl>
              <p className="wc-vergelijk">{gym.overHoog <= 0 ? WC.waarde.nietsOver : WC.waarde.welOver}</p>
            </WcUitkomst>
          </div>

          {/* Cijfer 6 en 7: wel invullen, tellen niet mee in de drie getallen */}
          <div className="card wc-blok">
            <div className="wc-blok-kop">
              <h2>{WC.later.kop}</h2>
              <p>{WC.later.sub}</p>
            </div>
            <div className="wc-velden">
              {vak('perLid')}
              {vak('aanvragen')}
            </div>
            <p className="wc-noot"><strong>{WC.later.nootKop}</strong> {WC.later.noot}</p>
          </div>

          {/* De urenladder: wat een uur kost als een ander het doet, met het uurloon uit getal 1 ertussen */}
          <div className="card wc-blok">
            <div className="wc-blok-kop">
              <h2>{WC.ladder.kop}</h2>
              <p>{WC.ladder.sub}</p>
            </div>
            <div className="wc-ladder">
              {URENLADDER.map((t, i) => {
                const hier = trede !== null && i === trede;
                const onder = trede !== null && trede !== -1 && i > trede;
                return (
                  <div key={t.key} className={'wc-trede' + (hier ? ' is-hier' : '') + (onder ? ' is-onder' : '')}>
                    <span className="wc-trede-naam">{t.label}</span>
                    <span className="wc-trede-bedrag">{bedrag(t.van)} tot {bedrag(t.tot)} <small>{WC.ladder.perUur}</small></span>
                    {hier && <span className="wc-trede-jij">{ladderWie}: {bedrag(uur.perUur, 2)} {WC.ladder.perUur}</span>}
                    {onder && <span className="wc-trede-weg">{WC.ladder.weg}</span>}
                  </div>
                );
              })}
              {trede === -1 && (
                <div className="wc-trede is-hier is-buiten">
                  <span className="wc-trede-naam">{ladderWie}</span>
                  <span className="wc-trede-bedrag">{bedrag(uur.perUur, 2)} <small>{WC.ladder.perUur}</small></span>
                </div>
              )}
            </div>
            <div className={'wc-uitkomst' + (uEcht ? ' is-eigen' : '')}>
              <span className={'wc-chip ' + (uEcht ? 'wc-chip-eigen' : 'wc-chip-voorbeeld')}>{uEcht ? WC.chip.eigen : WC.chip.voorbeeld}</span>
              {ladderTekst && <p className="wc-vergelijk" aria-live="polite">{ladderTekst}</p>}
              <ul className="wc-ladder-regels">
                {WC.ladder.regels.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
          </div>

          <div className="wc-samen">
            <h2>{WC.samen.kop}</h2>
            {samen.map((r, i) => (
              <div key={i} className="wc-samen-rij">
                <div>
                  <span className="wc-samen-titel">{r.titel}</span>
                  <span className={'wc-samen-label' + (r.eigen ? ' is-eigen' : '')}>{r.eigen ? WC.chip.eigen : WC.chip.voorbeeld}</span>
                </div>
                <div className={'wc-samen-waarde' + (r.eigen ? ' is-eigen' : '') + (r.lang ? ' is-lang' : '')}>
                  {r.waarde === null ? <small>{WC.samen.nul}</small> : <React.Fragment>{r.waarde}<small>{r.eenheid}</small></React.Fragment>}
                </div>
              </div>
            ))}
            <p className="wc-samen-tip"><Icon data-lucide="camera" aria-hidden="true"></Icon><span>{WC.samen.tip}</span></p>
          </div>

          <p className="wc-papier">{WC.papier.vraag} <a href={WB.form.uitlegUrl} target="_blank" rel="noopener noreferrer">{WC.papier.link}<Icon data-lucide="download" aria-hidden="true"></Icon></a></p>
        </div>
      </section>
    </React.Fragment>
  );
}

function WebinarCijfersPage() { return (<React.Fragment><Nav /><WebinarCijfers /><CtaFooter noCta /></React.Fragment>); }

/* Kort blok op de homepage: verwijst naar de mentorschap-pagina. */
function MentorTeaser() {
  useReveal();
  useLucide();
  const m = useIsMobile();
  const T = MS.teaser;
  const founders = [...GOP.overons.founders].reverse();
  const lnk = (h) => route(h);
  return (
    <section className="section" style={{ background: '#fff', padding: m ? '48px 0' : '80px 0' }}>
      <div className="wrap">
        <div data-reveal className="card" style={{ maxWidth: 960, margin: '0 auto', padding: m ? '26px 22px' : '36px 40px', border: '2px solid var(--mint)', display: 'flex', flexDirection: m ? 'column' : 'row', gap: m ? 22 : 40, alignItems: 'center' }}>
          <div style={{ display: 'flex', flexShrink: 0 }}>
            {founders.map((f, i) => (
              <img key={i} src={GO.A + f.photo} alt={f.name} style={{ width: m ? 72 : 96, height: m ? 72 : 96, borderRadius: 999, objectFit: 'cover', border: '3px solid #fff', boxShadow: 'var(--shadow-card)', marginLeft: i ? -18 : 0, position: 'relative', zIndex: 2 - i }} />
            ))}
          </div>
          <div style={{ flex: 1 }}>
            <span style={{ display: 'inline-block', fontSize: 11.5, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', background: 'var(--mint-tint)', color: 'var(--mint-deep)', padding: '5px 12px', borderRadius: 999 }}>{T.pill}</span>
            <h3 style={{ fontSize: m ? 22 : 26, fontWeight: 800, letterSpacing: '-.025em', lineHeight: 1.2, color: 'var(--ink)', marginTop: 12 }}>{T.title}</h3>
            <p style={{ fontSize: 15.5, lineHeight: 1.6, color: 'var(--fg2)', marginTop: 10 }}>{T.body}</p>
            <a href={lnk('mentorschap.html')} className="btn-ghost" style={{ marginTop: 14 }}>{T.link}<Icon data-lucide="arrow-right"></Icon></a>
          </div>
        </div>
      </div>
    </section>
  );
}

/* Kort blok op de leadopvolgingspagina: elke lead begint bij je website. */
function WebsiteTeaser() {
  useReveal();
  useLucide();
  const m = useIsMobile();
  const lnk = (h) => route(h);
  return (
    <section className="section section-soft" style={{ padding: m ? '48px 0' : '80px 0' }}>
      <div className="wrap">
        <div data-reveal style={{ maxWidth: 720, margin: '0 auto', textAlign: 'center' }}>
          <div className="eyebrow" style={{ marginBottom: 16 }}>Het begint bij je website</div>
          <h2 style={{ fontSize: 'clamp(26px,3.2vw,40px)', fontWeight: 800, letterSpacing: '-.025em', color: 'var(--ink)' }}>Opvolging werkt pas als er iets binnenkomt.</h2>
          <p style={{ fontSize: m ? 16 : 18, lineHeight: 1.6, color: 'var(--fg3)', marginTop: 16 }}>Elke lead in GymOps begint op je website: gevonden in Google en AI, een formulier dat direct in je systeem landt, en eventpagina's met betaling en berichtenflow erbij. Wij bouwen die site op maat, als onderdeel van GymOps.</p>
          <a href={lnk('website.html')} className="btn btn-primary" style={{ marginTop: 26 }}>meer over je website<Icon data-lucide="arrow-right"></Icon></a>
        </div>
      </div>
    </section>
  );
}

/* ============================ HomeNieuw ============================ */
/* Voorbeeld van de homepage in de nieuwe insteek. Staat op /home-nieuw met
   noindex. Alle teksten staan hieronder in HN, zodat je ze los van de
   componenten kunt aanpassen. */
const HN = {
  hero: {
    eyebrow: 'Voor gym-eigenaren in Nederland en België',
    headline: ['Een gym die draait.', 'Ook zonder jou.'],
    sub: 'GymOps helpt je leden langer te behouden. De software signaleert wie aandacht nodig heeft, zet taken klaar voor je coaches en volgt nieuwe aanvragen op.',
    support: 'Ingericht en begeleid door de twee gym-eigenaren.',
    primary: 'Plan een demo',
  },
  opening: {
    kop: 'Je bent een gym begonnen om levens te veranderen.',
    tekst: 'Niet om vast te zitten in een slechtbetaalde baan die je zelf hebt verzonnen. Toch is dat waar veel eigenaren na een paar jaar staan: zestig uur per week, alles zelf doen, en aan het eind van de maand minder overhouden dan in loondienst. Dat ligt niet aan jou. Het ligt aan hoe je gym is ingericht.',
  },
  vragen: {
    eyebrow: 'Drie vragen die we elke gym-eigenaar stellen',
    title: 'Wat kost het je nu, zonder systeem?',
    /* Rekenregel: de bezoeker vult zelf in wat een lid per maand is; twee jaar staat vast.
       factor = aantal leden dat je per jaar misloopt (2 leads/maand de helft geteld = 12,
       1 gered lid/maand met de halve rit = 6, 1 terugkeerder/maand = 12). */
    standaardBedrag: 100,
    maanden: 24,
    items: [
      { tag: 'De lead', icon: 'zap', q: 'Hoeveel aanvragen bleven er vorig jaar liggen?', body: 'Tussen een paar facturen in je inbox, een opzegging en een PostNL-melding. Je dacht: doe ik vanavond. Maar toen stond je weer op de vloer.', factor: 12, foot: '2 gemiste leads per maand, waarvan er één lid wordt.' },
      { tag: 'Het lid', icon: 'heart', q: 'Hoeveel leden zijn er aan het wegzakken?', body: 'Drie keer per week, dan één keer, dan af en toe, dan opgezegd. Iedereen had het kunnen zien. Niemand kreeg het te horen.', factor: 6, foot: '1 gered lid per maand, eerlijk gerekend met de halve rit.' },
      { tag: 'Het ex-lid', icon: 'rotate-ccw', q: 'De warmste leads die er zijn.', body: 'De goedkoopste leden die je ooit krijgt. Ze kennen je gym, je coaches, je cultuur. Er hoeft alleen iemand te zeggen: we missen je.', factor: 12, foot: '1 terugkeerder per maand.' },
    ],
    somSub: 'Voorzichtig geschat, met jouw bedrag per lid. Upsell naar PT, small group en voeding is nog niet eens meegeteld.',
    meerDanGeld: {
      kop: 'En dat is alleen het geld.',
      tekst: 'Wat het je verder kost, staat op geen enkele factuur: de avonden op de bank met je telefoon, de vakantie die je weer niet neemt, coaches die wachten tot jij het zegt. Een eigenaar die opbrandt, komt niet vooruit. En een gym die alleen draait als jij erbij bent, staat stil zodra jij even niet kunt.',
    },
  },
  lisa: {
    eyebrow: 'Zo werkt het in de praktijk',
    title: 'Volg Lisa. Van aanvraag tot lid, en terug.',
    intro: 'Dit is Lisa. Ze is 34 en wil weer fitter worden. Dinsdagavond zit ze op de bank, telefoon in de hand, op zoek naar een gym.',
    lead: {
      title: 'Dinsdagavond, 21:38. Lisa vult je formulier in.',
      items: [
        { icon: 'zap', title: 'Binnen één minuut reactie', body: 'Lisa heeft direct een appje en een mail, met een moment voor een kennismaking. Het momentum van 21:41 is morgen weg.' },
        { icon: 'list-checks', title: 'Een taak bij je coach', body: 'Geen aanvraag in een inbox tussen alle andere mail, maar een taak: bel Lisa. Vandaag nog.' },
        { icon: 'repeat', title: 'Opvolging tot er antwoord is', body: 'Geen reactie, no-show of "ik denk er nog over na"? GymOps blijft opvolgen in een natuurlijk ritme.' },
      ],
      link: { label: 'meer over leadopvolging', href: 'leadopvolging.html' },
      volgende: 'Lisa wordt lid',
    },
    lid: {
      title: 'Wij automatiseren het signaal, niet het gesprek.',
      sub: 'Boven de lijn: taken voor je team. Onder de lijn: wat Lisa ontvangt. Ga met je muis over een moment en je ziet wat het triggert.',
      legenda: [['task', 'Taak voor je team'], ['msg', 'Bericht aan Lisa'], ['signal', 'Signaal wordt taak']],
      fases: [['De eerste 90 dagen', 0, 50], ['Daarna, twee jaar lang', 50, 100]],
      momenten: [
        { pos: 3, kind: 'msg', lane: 1, when: 'Dag 1', title: 'Welkom, Lisa', trigger: 'Lid geworden in SportBit', detail: 'Wat ze kan verwachten, haar inlog en wanneer haar eerste les is. Vanuit het systeem, in jouw woorden.' },
        { pos: 9, kind: 'task', lane: 1, when: 'Week 1', title: 'Bel Lisa: hoe was je eerste week?', trigger: '7 dagen lid', detail: 'Spierpijn, vragen, twijfel. Het eerste hobbeltje is precies het moment om even te bellen.' },
        { pos: 15, kind: 'msg', lane: 2, when: 'Week 2', title: 'Videoselfie van de coach', trigger: '14 dagen lid', detail: '"Lisa, wat goed dat je twee weken lid bent. Trots op je." Geen standaardmail, maar een gezicht.' },
        { pos: 22, kind: 'task', lane: 2, when: 'Week 4', title: 'Leg een verrassing klaar', trigger: '30 dagen lid', detail: 'Een shirt of een badge van jouw gym. Wat het is verzin je zelf, de taak maken wij.' },
        { pos: 30, kind: 'signal', lane: 3, when: 'Dag 45', title: 'Lisa 2 weken niet gezien', trigger: 'Geen check-in in 14 dagen', detail: 'Geen automatische mail, die heeft ze na twee keer door. Een coach appt of belt: hé Lisa, waar ben je? Ik mis je.' },
        { pos: 38, kind: 'msg', lane: 1, when: 'Dag 60', title: 'Review en Bring a Friend', trigger: '20 bezoeken', detail: 'Ze zit er goed in. Nu vraag je een Google-review, en: weet je nog iemand die we kunnen helpen?' },
        { pos: 47, kind: 'task', lane: 2, when: 'Dag 90', title: 'Kwartaal-check-in', trigger: '90 dagen lid, daarna elk kwartaal', detail: 'Zit je nog op je plek? Doel bijstellen, en het moment voor small group, PT of voedingsadvies.' },
        { pos: 56, kind: 'task', lane: 1, when: 'Maand 5', title: '50 bezoeken: cadeau en foto', trigger: '50e check-in', detail: 'In het zonnetje, foto op je socials. Die delen leden zelf ook verder.' },
        { pos: 64, kind: 'msg', lane: 2, when: 'Verjaardag', title: 'Videoselfie van de eigenaar', trigger: 'Geboortedatum uit SportBit', detail: 'Best uniek als je die op je verjaardag krijgt. Tekst en toon stel je zelf in.' },
        { pos: 72, kind: 'msg', lane: 1, when: 'Maand 9', title: 'Eerste pull-up gevierd', trigger: 'PR gelogd', detail: 'PR’s worden niet vergeten. Ook niet bij leden die je toevallig weinig ziet.' },
        { pos: 81, kind: 'task', lane: 2, when: 'Maand 11', title: '100 bezoeken: kaart in de bus', trigger: '100e check-in', detail: 'Handgeschreven, in 15 seconden vanuit de app: "Hey Lisa, wat ben jij goed bezig. Wij zijn trots op je." Een echte kaart valt op tussen het werk en de pakketten.' },
        { pos: 91, kind: 'signal', lane: 1, when: 'Maand 15', title: 'Van 3× naar 1× per week', trigger: 'Opkomst daalt ten opzichte van haar eigen ritme', detail: 'Precies het signaal dat anders niemand ziet. Taak bij haar coach: bel Lisa.' },
      ],
      resultaat: [
        { van: '± 13 mnd', naar: '± 28 mnd', lbl: 'gemiddelde lidduur, zonder en met klantreis', sub: 'Zelfde sport, hetzelfde soort leden. Ruim een jaar langer, dus ruim € 1.000 méér per lid.' },
        { van: '€ 100', naar: '€ 160', lbl: 'omzet per lid per maand, zonder en met klantreis', sub: 'Small group, PT, voeding en events tillen de omzet per lid omhoog. En je leden halen hun doelen.' },
      ],
      link: { label: 'meer over ledenbehoud', href: 'ledenbehoud.html' },
      volgende: 'Anderhalf jaar later zegt Lisa toch op',
    },
    exlid: {
      eyebrow: 'Het ex-lid',
      title: 'Een ex-lid hoeft geen ex-lid te blijven.',
      sub: 'Het zijn de warmste leads die je ooit krijgt. Ze kennen je gym, je coaches en je cultuur. Er is maar een klein duwtje nodig, als iemand het maar doet. Neem Lisa: anderhalf jaar lid, knieklachten, en ze zegt op. Zo loopt dat bij ons.',
      stations: [
        { lbl: 'opzegging', title: 'De opzegging', body: 'Lisa zegt op via het opzegformulier op je site, met reden: knieklachten. De opzegtermijn staat bovenaan, dus geen discussie over geld als laatste gevoel. Binnen één minuut ligt er een taak bij je team: bel Lisa vandaag.' },
        { lbl: 'gesprek', title: 'Eerst een gesprek', body: 'Geen "opzegging verwerkt, klaar", maar een coach die appt: wat vervelend van je knie, heb je morgen tijd om te bellen? Vaak blijkt de opzegging een programmavraag.', quote: '"Met je knie is semi-PT nu veel slimmer dan de groepsles. Coach Max belt je over je startdatum."', zijpad: 'Soms eindigt het hier: Lisa blijft, in het juiste programma.' },
        { lbl: 'warm afscheid', title: 'Warm afscheid', body: 'Gaat ze toch, dan gaat ze warm weg. Op haar laatste dag een persoonlijk bericht: mooi om te zien hoe je gegroeid bent, de deur staat altijd open. Zo praat ze op verjaardagen positief over jouw gym.' },
        { lbl: 'in beeld blijven', title: 'In beeld blijven', body: 'Nieuwsbrief, de HYROX-simulatie, Bring a Friend. Niet te veel, net genoeg. Niet spammerig, wél aanwezig.' },
        { lbl: 'de kaart', title: 'De kaart op de mat', body: 'Drie maanden later valt een handgeschreven kaart op de mat, met een QR voor een gratis week. Scant ze, dan komt ze binnen met een taak en landt ze op: welkom terug, je eerste twee lessen staan klaar.' },
        { lbl: 'weer lid', title: 'Weer lid', body: 'Af en toe een persoonlijk berichtje aan een paar oud-leden: hé Lisa, hoe gaat het met je knie? Daar komen gesprekken uit, en intakes. Zo halen we maandelijks ex-leden terug bij onze klanten.', quote: '"Wat toevallig dat je appt! Knie is top en ik wilde nét weer beginnen."' },
      ],
      slot: 'De cirkel is rond. En hij draait ook als jij vier weken weg bent: elke taak komt bij de juiste coach, elke automatisering loopt door.',
    },
    slot: 'Elke stap eindigt in een taak bij de juiste coach. Niet opgepakt? Morgen staat hij er weer. Valt iemand uit, dan neemt een collega in één klik over.',
  },
  download: {
    eyebrow: 'Wat je niet kunt downloaden',
    title: ['Software kun je kopiëren.', 'De weg niet.'],
    cards: [
      { k: 'Al onze gyms lopen dezelfde route', b: 'Wij hebben dit pad zelf gelopen, in onze eigen gyms. Dezelfde klantreis, dezelfde taken, dezelfde cijfers. Wat werkt houden we, wat niet werkt gaat eruit. Jij krijgt de route zoals hij nu is, en elke verbetering erbij.' },
      { k: 'De data van alle aangesloten gyms', b: 'Elke gym op GymOps voegt cijfers toe: leads, verloop, omzet per lid. Daardoor zien we steeds beter wat werkt en wat niet. En jij ziet hoe jouw gym ervoor staat naast de rest.' },
      { k: 'Begeleiding door gym-eigenaren', b: 'Support van mensen die zelf een gym runnen en weten hoe een dinsdagavond eruitziet. We helpen je bij de inrichting en blijven bereikbaar als je team ermee werkt.' },
    ],
    mentor: { pill: 'Vanaf nu voor iedereen', lead: '1-op-1 mentorschap erbij.', body: 'Een mentor die élke dag meekijkt in jouw eigen systeem: je leden, je in- en uitstroom, je cijfers. Alleen 1-op-1 en minimaal zes maanden, dus een beperkt aantal plekken.' },
  },
  oprichters: {
    eyebrow: 'Wij lopen de route zelf',
    title: 'Niet bedacht op een kantoor. Gebouwd op de vloer.',
    people: [
      { photo: 'jeroen-van-duijn.webp', name: 'Jeroen van Duijn', role: 'Eigenaar CrossFit Leiden', tekst: ['Als eigenaar van CrossFit Leiden weet ik als geen ander hoe het is om alles zelf te doen. Ik wilde een systeem dat voor mij werkt, ook als ik zelf op de vloer sta.', 'Vandaag draait mijn gym volledig op GymOps. Ik kan me eerlijk gezegd niet meer voorstellen hoe het zonder was.'] },
      { photo: 'bart-peekstok.webp', name: 'Bart Peekstok', role: 'Eigenaar CrossFit Alkmaar', tekst: ['Ik weet hoe een gym werkt, want ik sta er zelf al meer dan 12 jaar middenin. GymOps zorgt ervoor dat we niemand vergeten, onze teksten en cadeautjes zijn nog steeds oprecht en persoonlijk.', 'Dit is wat ik zelf tien jaar geleden al had willen hebben.'] },
    ],
    link: { label: 'lees ons hele verhaal', href: 'over-ons.html' },
  },
  systeem: {
    eyebrow: 'Uitgezoomd',
    title: ['Nu ben jij de lijm tussen tien tools.', 'En jij bent altijd de lijm.'],
    zonder: { lbl: 'Zonder GymOps', items: ['Website laten bouwen, daarna hosting en onderhoud', 'Mailchimp, een SEO-partij, landingspagina’s', 'Calendly voor kennismakingen', 'Eventbrite of Weeztix voor je events', 'Typeform voor de intake', 'WhatsApp Business op je privételefoon', 'Sheets voor de lijstjes, Gmail voor de opvolging', 'Zapier om het aan elkaar te knopen'], tot: 'En elke avond ben jij degene die het aan elkaar plakt.' },
    met: { lbl: 'Met GymOps', items: ['Eén systeem, één login', 'Website, leads, klantreis, events, kaarten en taken praten met elkaar', 'WhatsApp en e-mail vanuit het systeem, niet vanaf jouw telefoon', 'Gebruik je SportBit? Dan koppelen we direct met je ledenadministratie. GymOps werkt ook zonder die koppeling.'], tot: 'Eén login, één overzicht, en je team ziet hetzelfde als jij.' },
  },
  cta: {
    eyebrow: 'En nu jij',
    title: 'Klaar voor een gym die draait, ook zonder jou?',
    sub: 'Plan een demo van 30 minuten. We laten je zien hoe het systeem voor jouw gym werkt, en waar je morgen kunt beginnen.',
    primary: 'Plan een demo',
  },
};

const euro = (n) => '€ ' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/* Wat een lid per maand betaalt. Ingevuld op de homepage of de prijzenpagina,
   en onthouden in de browser zodat beide pagina's hetzelfde bedrag laten zien. */
const LIDBEDRAG_KEY = 'gymops_lidbedrag';
function useLidBedrag(standaard) {
  const [bedrag, setBedragState] = React.useState(String(standaard));
  React.useEffect(() => {
    try { const v = window.localStorage.getItem(LIDBEDRAG_KEY); if (v != null && v !== '') setBedragState(v); } catch (e) {}
  }, []);
  const setBedrag = (v) => { setBedragState(v); try { window.localStorage.setItem(LIDBEDRAG_KEY, v); } catch (e) {} };
  return [bedrag, setBedrag];
}

/* Kleuren per soort moment op de tijdlijn. */
const HN_KIND = {
  task: { bg: 'var(--ink)', fg: '#fff', dot: 'var(--ink)', lbl: 'Taak voor je team' },
  msg: { bg: 'var(--mint)', fg: '#fff', dot: 'var(--mint)', lbl: 'Bericht aan Lisa' },
  signal: { bg: 'var(--amber)', fg: '#fff', dot: 'var(--amber)', lbl: 'Signaal wordt taak' },
};

function HeroNieuw() {
  useLucide();
  const m = useIsMobile();
  const h = HN.hero;
  return (
    <header style={{ position: 'relative', background: 'var(--ink)', color: '#fff', overflow: 'hidden', paddingTop: 74 }}>
      <HeaderBg />
      <div style={{ position: 'absolute', top: -160, right: -120, width: 620, height: 620, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(16,185,129,.22), transparent 62%)', filter: 'blur(20px)', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', inset: 0, backgroundImage: 'radial-gradient(rgba(255,255,255,.05) 1px, transparent 1px)', backgroundSize: '26px 26px', pointerEvents: 'none', maskImage: 'linear-gradient(to bottom, #000, transparent 70%)', WebkitMaskImage: 'linear-gradient(to bottom, #000, transparent 70%)' }} />

      <div className="wrap" style={{ position: 'relative', paddingTop: m ? 44 : 80, paddingBottom: m ? 44 : 64, textAlign: 'center' }}>
        <div className="eyebrow eyebrow-dark" data-reveal style={{ marginBottom: m ? 16 : 22 }}>{h.eyebrow}</div>
        <SplitHeadline lines={h.headline} style={{ fontSize: 'clamp(38px, 8vw, 78px)', fontWeight: 800, letterSpacing: '-.04em', lineHeight: 1.02, color: '#fff', maxWidth: 940, margin: '0 auto' }} />
        <div data-reveal style={{ maxWidth: 690, margin: m ? '22px auto 0' : '28px auto 0', transitionDelay: '.2s' }}>
          <p style={{ fontSize: m ? 17 : 20, lineHeight: 1.55, color: 'rgba(255,255,255,.92)' }}>{h.sub}</p>
          <p style={{ fontSize: m ? 14 : 16, lineHeight: 1.55, color: 'rgba(255,255,255,.78)', marginTop: 12 }}>{h.support}</p>
        </div>
        <div data-reveal style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: m ? 28 : 38, justifyContent: 'center', transitionDelay: '.3s' }}>
          <a href={BOOKING_URL} onClick={openLeadFormClick} className="btn btn-primary">{h.primary}<Icon data-lucide="arrow-right"></Icon></a>
          <a href="/routekaart" className="btn btn-outline-light">Maak mijn routekaart<Icon data-lucide="map"></Icon></a>
        </div>
      </div>

      <div className="marquee-hero" style={{ position: 'relative', borderTop: '1px solid rgba(255,255,255,.1)', padding: m ? '22px 0 28px' : '26px 0 34px' }}>
        <div className="wrap"><p style={{ textAlign: 'center', fontSize: m ? 13.5 : 15, fontWeight: 600, letterSpacing: '.02em', color: 'rgba(255,255,255,.8)', marginBottom: m ? 18 : 24 }}><b style={{ color: '#fff' }}>{GO.trusted.length} gyms</b> in Nederland en België draaien op GymOps</p></div>
        <div className="marquee">
          <div className="marquee-track">
            {[...GO.trusted, ...GO.trusted].map((l, i) => (
              <a key={i} className="mq-item" href={l.url} target="_blank" rel="noopener noreferrer" title={l.name} aria-label={l.name}><img src={GO.A + l.src} alt={l.name} style={l.scale ? { transform: `scale(${l.scale})` } : undefined} /></a>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
}

/* Openingsalinea direct onder de hero. */
function Opening() {
  useReveal();
  const m = useIsMobile();
  const O = HN.opening;
  return (
    <section className="section" style={{ background: '#fff', padding: m ? '52px 0 8px' : '88px 0 16px' }}>
      <div className="wrap">
        <div data-reveal style={{ maxWidth: 680, margin: '0 auto', textAlign: 'center' }}>
          <p style={{ fontSize: m ? 22 : 28, fontWeight: 800, letterSpacing: '-.025em', lineHeight: 1.2, color: 'var(--ink)' }}>{O.kop}</p>
          <p style={{ fontSize: m ? 16.5 : 19, lineHeight: 1.65, color: 'var(--fg2)', marginTop: 16 }}>{O.tekst}</p>
        </div>
      </div>
    </section>
  );
}

/* Prijzenpagina: dezelfde som als op de homepage, maar als rekening.
   Onderaan de tegenpost: wat GymOps per jaar kost. */
const KS = {
  eyebrow: 'Wat het je nu kost',
  title: 'Reken eerst uit wat niets doen kost.',
  sub: 'Dezelfde drie posten als op de homepage, voorzichtig geteld. Vul in wat een lid bij jou per maand betaalt.',
  regels: [
    { label: 'Aanvragen die blijven liggen', sub: '2 gemiste leads per maand, waarvan er één lid wordt', factor: 12 },
    { label: 'Leden die wegzakken zonder dat iemand belt', sub: '1 gered lid per maand, met de halve rit gerekend', factor: 6 },
    { label: 'Ex-leden die niemand terugvraagt', sub: '1 terugkeerder per maand', factor: 12 },
  ],
  gymopsPerMaand: 450,
};

function KostenSom() {
  useReveal();
  useLucide();
  const m = useIsMobile();
  const V = HN.vragen;
  const [bedrag, setBedrag] = useLidBedrag(V.standaardBedrag);
  const fee = Math.max(0, parseFloat(String(bedrag).replace(',', '.')) || 0);
  const perLid = fee * V.maanden;
  const totaal = KS.regels.reduce((acc, r) => acc + r.factor * perLid, 0);
  const gymopsJaar = KS.gymopsPerMaand * 12;
  const maandenPerLid = perLid > 0 ? Math.max(1, Math.floor(perLid * 12 / gymopsJaar)) : 0;
  return (
    <section className="section section-soft">
      <div className="wrap" style={{ maxWidth: 760 }}>
        <SectionHead eyebrow={KS.eyebrow} title={KS.title} sub={KS.sub} max={640} />
        <div data-reveal style={{ display: 'flex', justifyContent: 'center', marginTop: 28 }}>
          <div style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '10px 12px', padding: m ? '14px 16px' : '16px 24px', borderRadius: 18, background: '#fff', border: '1px solid var(--border)', fontSize: m ? 16 : 18, color: 'var(--fg2)' }}>
            <span>Eén lid is</span>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#fff', border: '1.5px solid var(--mint)', borderRadius: 12, padding: '6px 12px', boxShadow: 'var(--shadow-sm)' }}>
              <span style={{ fontWeight: 800, color: 'var(--mint-deep)' }}>€</span>
              <input type="number" inputMode="decimal" min="0" step="5" value={bedrag} onChange={(e) => setBedrag(e.target.value)} aria-label="Wat een lid per maand betaalt"
                style={{ width: 76, border: 0, outline: 'none', background: 'transparent', font: 'inherit', fontWeight: 800, fontSize: m ? 20 : 22, color: 'var(--ink)', letterSpacing: '-.02em', fontVariantNumeric: 'tabular-nums' }} />
            </label>
            <span>per maand, gemiddeld twee jaar.</span>
            <span style={{ fontWeight: 800, color: 'var(--mint-deep)', fontVariantNumeric: 'tabular-nums' }}>Dus {euro(perLid)} per lid.</span>
          </div>
        </div>

        <div data-reveal className="card" style={{ marginTop: 28, padding: m ? '24px 20px' : '36px 40px' }}>
          {KS.regels.map((r, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 14, padding: '14px 0', borderTop: i === 0 ? 'none' : '1px solid var(--border)' }}>
              <Icon data-lucide="minus" style={{ width: 18, height: 18, color: 'var(--danger)', flexShrink: 0, marginTop: 3 }}></Icon>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: m ? 15 : 16, fontWeight: 700, color: 'var(--ink)' }}>{r.label}</div>
                <div style={{ fontSize: 13, color: 'var(--fg3)', marginTop: 2 }}>{r.sub}</div>
              </div>
              <div style={{ fontSize: m ? 15 : 16, fontWeight: 700, color: 'var(--fg2)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{euro(r.factor * perLid)}<span style={{ fontSize: 11, color: 'var(--fg3)', fontWeight: 600 }}>/jaar</span></div>
            </div>
          ))}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 18, paddingTop: 18, borderTop: '2px solid var(--ink)' }}>
            <span style={{ fontSize: m ? 15 : 17, fontWeight: 700, color: 'var(--fg2)' }}>Wat niets doen je kost</span>
            <span style={{ fontSize: m ? 20 : 24, fontWeight: 800, color: 'var(--ink)', letterSpacing: '-.02em', fontVariantNumeric: 'tabular-nums' }}>{euro(totaal)}<span style={{ fontSize: 12, color: 'var(--fg3)', fontWeight: 600 }}>/jaar</span></span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
            <span style={{ fontSize: m ? 15 : 17, fontWeight: 700, color: 'var(--mint-deep)' }}>Wat GymOps kost</span>
            <span style={{ fontSize: m ? 20 : 24, fontWeight: 800, color: 'var(--mint-deep)', letterSpacing: '-.02em', fontVariantNumeric: 'tabular-nums' }}>{euro(gymopsJaar)}<span style={{ fontSize: 12, color: 'var(--fg3)', fontWeight: 600 }}>/jaar</span></span>
          </div>
          <p style={{ fontSize: 13, color: 'var(--fg3)', marginTop: 6, textAlign: 'right' }}>€ {KS.gymopsPerMaand} per maand, excl. btw. Upsell naar PT, small group en voeding is niet meegeteld.</p>
        </div>

        {maandenPerLid > 0 && (
          <div data-reveal style={{ marginTop: 22, textAlign: 'center', background: 'var(--ink)', borderRadius: 18, padding: m ? '24px 22px' : '30px 32px' }}>
            <p style={{ fontSize: m ? 18 : 22, fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.3, color: '#fff' }}>Eén gered lid per <span style={{ color: 'var(--mint-light)' }}>{maandenPerLid === 1 ? 'maand' : maandenPerLid + ' maanden'}</span> betaalt GymOps al terug.</p>
            <p style={{ fontSize: 14, color: 'rgba(255,255,255,.6)', marginTop: 8 }}>Bij {euro(fee)} per lid per maand. Alles daarboven is winst.</p>
          </div>
        )}
      </div>
    </section>
  );
}

function DrieVragen() {
  useReveal();
  useLucide();
  const m = useIsMobile();
  const V = HN.vragen;
  const [bedrag, setBedrag] = useLidBedrag(V.standaardBedrag);
  const fee = Math.max(0, parseFloat(String(bedrag).replace(',', '.')) || 0);
  const perLid = fee * V.maanden;
  const totaal = V.items.reduce((acc, it) => acc + it.factor * perLid, 0);
  return (
    <section className="section" style={{ background: '#fff', padding: m ? '54px 0' : '96px 0' }}>
      <div className="wrap">
        <div data-reveal style={{ textAlign: 'center', maxWidth: 780, margin: '0 auto' }}>
          <div className="eyebrow" style={{ marginBottom: 18 }}>{V.eyebrow}</div>
          <h2 style={{ fontSize: 'clamp(30px,4.4vw,54px)', fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1.04, color: 'var(--ink)' }}>{V.title}</h2>
          <div style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '10px 12px', marginTop: 24, padding: m ? '14px 16px' : '16px 24px', borderRadius: 18, background: 'var(--bg-soft)', border: '1px solid var(--border)', fontSize: m ? 16 : 18, color: 'var(--fg2)' }}>
            <span>Eén lid is</span>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#fff', border: '1.5px solid var(--mint)', borderRadius: 12, padding: '6px 12px', boxShadow: 'var(--shadow-sm)' }}>
              <span style={{ fontWeight: 800, color: 'var(--mint-deep)' }}>€</span>
              <input type="number" inputMode="decimal" min="0" step="5" value={bedrag} onChange={(e) => setBedrag(e.target.value)} aria-label="Wat een lid per maand betaalt"
                style={{ width: 76, border: 0, outline: 'none', background: 'transparent', font: 'inherit', fontWeight: 800, fontSize: m ? 20 : 22, color: 'var(--ink)', letterSpacing: '-.02em', fontVariantNumeric: 'tabular-nums' }} />
            </label>
            <span>per maand, gemiddeld twee jaar.</span>
            <span style={{ fontWeight: 800, color: 'var(--mint-deep)', fontVariantNumeric: 'tabular-nums' }}>Dus {euro(perLid)} per lid.</span>
          </div>
          <p style={{ fontSize: 13.5, color: 'var(--fg3)', marginTop: 12 }}>Vul in wat een lid bij jou per maand betaalt. De bedragen hieronder rekenen mee.</p>
        </div>
        <div data-reveal-stagger style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : 'repeat(3, 1fr)', gap: m ? 14 : 20, marginTop: m ? 34 : 52 }}>
          {V.items.map((it, i) => (
            <div key={i} className="card promise-card" style={{ padding: m ? 22 : 28, display: 'flex', flexDirection: 'column', transitionDelay: (i * 0.08) + 's' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="icon-chip" style={{ width: 38, height: 38, borderRadius: 11 }}><Icon data-lucide={it.icon} style={{ width: 18, height: 18, color: 'var(--mint-deep)' }}></Icon></div>
                <div className="eyebrow" style={{ fontSize: 12.5 }}>{it.tag}</div>
              </div>
              <h3 style={{ fontSize: 21, fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.25, color: 'var(--ink)', marginTop: 16 }}>{it.q}</h3>
              <p style={{ fontSize: 14.5, lineHeight: 1.6, color: 'var(--fg3)', marginTop: 10, flex: 1 }}>{it.body}</p>
              <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
                <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-.03em', color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>{euro(it.factor * perLid)} <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--fg3)', letterSpacing: 0 }}>per jaar</span></div>
                <div style={{ fontSize: 13, color: 'var(--fg3)', marginTop: 4 }}>{it.foot}</div>
              </div>
            </div>
          ))}
        </div>
        <div data-reveal style={{ marginTop: 20, padding: m ? '22px 22px' : '26px 34px', borderRadius: 20, background: 'var(--ink)', color: '#fff', display: 'grid', gridTemplateColumns: m ? '1fr' : 'auto 1fr', gap: m ? 14 : 34, alignItems: 'center' }}>
          <div>
            <div className="eyebrow eyebrow-dark" style={{ fontSize: 12.5, marginBottom: 6 }}>Samen, per jaar</div>
            <div style={{ fontSize: m ? 34 : 44, fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1, color: 'var(--mint-light)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{euro(totaal)}</div>
          </div>
          <p style={{ fontSize: m ? 15 : 16, lineHeight: 1.6, color: 'rgba(255,255,255,.72)', maxWidth: 560, margin: 0, paddingLeft: m ? 0 : 34, borderLeft: m ? 0 : '1px solid rgba(255,255,255,.14)' }}>{V.somSub}</p>
        </div>
        <div data-reveal style={{ maxWidth: 680, margin: (m ? 36 : 52) + 'px auto 0', textAlign: 'center' }}>
          <p style={{ fontSize: m ? 22 : 26, fontWeight: 800, letterSpacing: '-.025em', lineHeight: 1.2, color: 'var(--ink)' }}>{V.meerDanGeld.kop}</p>
          <p style={{ fontSize: m ? 16 : 18, lineHeight: 1.65, color: 'var(--fg2)', marginTop: 14 }}>{V.meerDanGeld.tekst}</p>
        </div>
      </div>
    </section>
  );
}

/* Zo werkt het: de drie dingen waar het om draait. */
const HN_WERKT = {
  eyebrow: 'Zo werkt het in de praktijk',
  title: 'Een gezonde gym draaien hoeft niet moeilijk te zijn.',
  sub: 'Leden behouden staat centraal. Nieuwe leden aantrekken en oud-leden terughalen maken het compleet.',
  items: [
    { icon: 'heart', tag: 'Leden', title: 'Zorg dat je leden lang lid blijven.', body: 'Leden blijven waar ze zich gezien voelen en waar ze met plezier naartoe gaan. Dat is geen toeval, maar een klantreis: van de eerste week tot het tweede jaar aandacht op het juiste moment, en een taak bij een coach zodra iemand wegzakt.', link: { label: 'meer over ledenbehoud', href: 'ledenbehoud.html' } },
    { icon: 'zap', tag: 'Leads', title: 'Zorg dat je leads binnenkomen, en volg ze op tot ze lid zijn.', body: 'Wie een aanvraag doet, wil nu geholpen worden, niet morgen. Elke aanvraag krijgt daarom binnen een minuut een reactie en een taak bij een coach. Niet één keer, maar tot er antwoord is, en tot de kennismaking echt gepland staat.', link: { label: 'meer over leadopvolging', href: 'leadopvolging.html' } },
    { icon: 'rotate-ccw', tag: 'Ex-leden', title: 'Haal je ex-leden terug.', body: 'Wie opzegt, hoeft geen ex-lid te blijven. Ze kennen je gym, je coaches en je cultuur, en met een goed gevoel vertrokken. Een warm afscheid, in beeld blijven, en op het juiste moment een persoonlijk berichtje. De warmste leads die er zijn.', link: { label: 'meer over ledenbehoud', href: 'ledenbehoud.html' } },
  ],
};

function ZoWerktHet() {
  useReveal();
  useLucide();
  const m = useIsMobile();
  const W = HN_WERKT;
  const lnk = (h) => route(h);
  return (
    <section className="section section-soft" style={{ padding: m ? '54px 0' : '96px 0' }}>
      <div className="wrap">
        <div data-reveal style={{ textAlign: 'center', maxWidth: 780, margin: '0 auto' }}>
          <div className="eyebrow" style={{ marginBottom: 18 }}>{W.eyebrow}</div>
          <h2 style={{ fontSize: 'clamp(30px,4.4vw,54px)', fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1.04, color: 'var(--ink)' }}>{W.title}</h2>
          <p style={{ fontSize: m ? 16 : 18, lineHeight: 1.6, color: 'var(--fg3)', maxWidth: 560, margin: '18px auto 0' }}>{W.sub}</p>
        </div>
        <div data-reveal-stagger style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : 'repeat(3, 1fr)', gap: m ? 14 : 20, marginTop: m ? 34 : 52 }}>
          {W.items.map((it, i) => (
            <div key={i} className="card" style={{ padding: m ? 22 : 28, display: 'flex', flexDirection: 'column', transitionDelay: (i * 0.08) + 's' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="icon-chip" style={{ width: 38, height: 38, borderRadius: 11 }}><Icon data-lucide={it.icon} style={{ width: 18, height: 18, color: 'var(--mint-deep)' }}></Icon></div>
                <div className="eyebrow" style={{ fontSize: 12.5 }}>{it.tag}</div>
              </div>
              <h3 style={{ fontSize: 21, fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.25, color: 'var(--ink)', marginTop: 16 }}>{it.title}</h3>
              <p style={{ fontSize: 14.5, lineHeight: 1.6, color: 'var(--fg3)', marginTop: 10, flex: 1 }}>{it.body}</p>
              <a href={lnk(it.link.href)} className="btn-ghost" style={{ fontSize: 15, marginTop: 18 }}>{it.link.label}<Icon data-lucide="arrow-right"></Icon></a>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* Verbinder tussen de stappen van Lisa: lijn, stip en een label met wat er gebeurt. */
function Verbinder({ label, soft }) {
  useReveal();
  const m = useIsMobile();
  return (
    <div className={soft ? 'section-soft' : ''} style={{ background: soft ? undefined : '#fff' }}>
      <div className="wrap">
        <div data-reveal style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: m ? '26px 0 8px' : '40px 0 12px' }}>
          <div style={{ width: 2, height: m ? 34 : 48, borderRadius: 2, background: 'linear-gradient(to bottom, var(--border), var(--mint))' }} />
          {label ? (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', borderRadius: 999, background: 'var(--ink)', color: '#fff', fontSize: 14, fontWeight: 700, boxShadow: 'var(--shadow-card)' }}>
              <span style={{ width: 8, height: 8, borderRadius: 999, background: 'var(--mint-light)' }} />{label}
            </div>
          ) : (
            <div style={{ width: 9, height: 9, borderRadius: 999, background: 'var(--mint)', boxShadow: '0 0 0 4px var(--mint-tint)' }} />
          )}
        </div>
      </div>
    </div>
  );
}

function LisaIntro() {
  useReveal();
  const m = useIsMobile();
  const L = HN.lisa;
  return (
    <section className="section" style={{ background: '#fff', padding: m ? '10px 0 0' : '20px 0 0' }}>
      <div className="wrap">
        <div data-reveal style={{ textAlign: 'center', maxWidth: 820, margin: '0 auto' }}>
          <div className="eyebrow" style={{ marginBottom: 18 }}>{L.eyebrow}</div>
          <h2 style={{ fontSize: 'clamp(30px,4.4vw,54px)', fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1.04, color: 'var(--ink)' }}>{L.title}</h2>
          <p style={{ fontSize: m ? 17 : 20, lineHeight: 1.6, color: 'var(--fg2)', maxWidth: 600, margin: '20px auto 0' }}>{L.intro}</p>
        </div>
      </div>
      <Verbinder />
    </section>
  );
}

/* Stap 1: de lead. Kop en drie punten, zonder nummer en zonder animatie. */
function LisaLead() {
  useReveal();
  useLucide();
  const m = useIsMobile();
  const L = HN.lisa.lead;
  const lnk = (h) => route(h);
  return (
    <section className="section" style={{ background: '#fff', padding: m ? '24px 0 0' : '36px 0 0' }}>
      <div className="wrap">
        <div data-reveal style={{ maxWidth: 760, margin: '0 auto', textAlign: 'center' }}>
          <h2 style={{ fontSize: 'clamp(26px,3.2vw,40px)', fontWeight: 800, letterSpacing: '-.025em', color: 'var(--ink)' }}>{L.title}</h2>
        </div>
        <div data-reveal style={{ maxWidth: 1040, margin: '0 auto', textAlign: 'center' }}>
          <div style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : 'repeat(3, 1fr)', gap: m ? 18 : 30, marginTop: 32 }}>
            {L.items.map((it, i) => (
              <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', textAlign: 'left' }}>
                <div className="icon-chip" style={{ width: 40, height: 40, borderRadius: 12, flexShrink: 0 }}><Icon data-lucide={it.icon} style={{ width: 19, height: 19, color: 'var(--mint-deep)' }}></Icon></div>
                <div>
                  <h4 style={{ fontSize: 16, fontWeight: 700, color: 'var(--fg1)' }}>{it.title}</h4>
                  <p style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--fg3)', marginTop: 4 }}>{it.body}</p>
                </div>
              </div>
            ))}
          </div>
          <a href={lnk(L.link.href)} className="btn-soft" style={{ marginTop: 26 }}>{L.link.label}<Icon data-lucide="arrow-right"></Icon></a>
        </div>
      </div>
      <Verbinder label={L.volgende} />
    </section>
  );
}

/* Stap 2: het lid, als klantreis-tijdlijn. Desktop: horizontale lijn met momenten
   erboven (team) en eronder (Lisa), popover bij hover. Mobiel: verticale lijst. */
function LisaTijdlijn() {
  useReveal();
  useLucide();
  const m = useIsMobile(900);
  const L = HN.lisa.lid;
  const lnk = (h) => route(h);
  const [actief, setActief] = React.useState(null);
  const [vast, setVast] = React.useState(false);
  const toon = (i) => { if (!vast) setActief(i); };
  const kies = (i) => { if (vast && actief === i) { setVast(false); setActief(null); } else { setVast(true); setActief(i); } };

  const kop = (
    <div data-reveal style={{ maxWidth: 760, margin: '0 auto', textAlign: 'center' }}>
      <h2 style={{ fontSize: 'clamp(26px,3.2vw,40px)', fontWeight: 800, letterSpacing: '-.025em', color: 'var(--ink)' }}>{L.title}</h2>
      <p style={{ fontSize: m ? 15.5 : 17, lineHeight: 1.6, color: 'var(--fg3)', marginTop: 14 }}>{m ? 'Boven elk moment staat wat het triggert. Aan de kleur zie je of het een taak voor je team is, een bericht aan Lisa, of een signaal dat een taak wordt.' : L.sub}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '8px 18px', marginTop: 18 }}>
        {L.legenda.map(([k, lbl]) => (
          <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 600, color: 'var(--fg2)' }}><span style={{ width: 10, height: 10, borderRadius: 999, background: HN_KIND[k].dot }} />{lbl}</span>
        ))}
      </div>
    </div>
  );

  const popover = (mo) => (
    <div style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 14, padding: '12px 14px', boxShadow: 'var(--shadow-lg)', textAlign: 'left', width: 250 }}>
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: HN_KIND[mo.kind].dot === 'var(--ink)' ? 'var(--fg3)' : HN_KIND[mo.kind].dot }}>{HN_KIND[mo.kind].lbl}</div>
      <div style={{ fontSize: 13, color: 'var(--fg2)', marginTop: 6 }}><span style={{ fontWeight: 700, color: 'var(--ink)' }}>Trigger:</span> {mo.trigger}</div>
      <div style={{ fontSize: 13.5, lineHeight: 1.5, color: 'var(--fg2)', marginTop: 6 }}>{mo.detail}</div>
    </div>
  );

  const desktop = (
    <div data-reveal style={{ marginTop: 44 }}>
      {/* fasen boven de lijn */}
      <div style={{ position: 'relative', height: 22, marginBottom: 8 }}>
        {L.fases.map(([lbl, a, b], i) => (
          <div key={i} style={{ position: 'absolute', left: a + '%', width: (b - a) + '%', textAlign: 'center', fontSize: 12, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: i === 0 ? 'var(--mint-deep)' : 'var(--fg3)' }}>
            <span style={{ background: '#fff', padding: '0 10px' }}>{lbl}</span>
            <div style={{ position: 'absolute', left: 8, right: 8, top: 9, borderTop: '1px dashed ' + (i === 0 ? 'rgba(16,185,129,.5)' : 'var(--border-strong)'), zIndex: -1 }} />
          </div>
        ))}
      </div>
      <div style={{ position: 'relative', height: 420 }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 4, marginTop: -2, borderRadius: 2, background: 'linear-gradient(to right, var(--mint) 0%, var(--mint) 50%, var(--border-strong) 50%, var(--border-strong) 100%)' }} />
        <div style={{ position: 'absolute', left: 0, top: '50%', width: 14, height: 14, marginTop: -7, marginLeft: -4, borderRadius: 999, background: 'var(--mint)', boxShadow: '0 0 0 4px var(--mint-tint)' }} />
        <div style={{ position: 'absolute', left: -4, top: 'calc(50% + 14px)', fontSize: 12, fontWeight: 700, color: 'var(--mint-deep)' }}>Lisa wordt lid</div>
        <div style={{ position: 'absolute', right: -4, top: 'calc(50% + 14px)', fontSize: 12, fontWeight: 700, color: 'var(--fg3)' }}>2 jaar</div>
        {L.momenten.map((mo, i) => {
          const top = mo.kind !== 'msg';
          const K = HN_KIND[mo.kind];
          const stem = mo.lane === 1 ? 34 : mo.lane === 2 ? 92 : 150;
          const open = actief === i;
          const align = mo.pos < 14 ? 'left' : mo.pos > 86 ? 'right' : 'center';
          return (
            <div key={i} style={{ position: 'absolute', left: mo.pos + '%', top: '50%', width: 0, zIndex: open ? 20 : 1 }}
              onMouseEnter={() => toon(i)} onMouseLeave={() => { if (!vast) setActief(null); }}>
              <div style={{ position: 'absolute', left: -1, width: 2, height: stem, background: open ? K.dot : 'var(--border-strong)', top: top ? -stem : 0, transition: 'background .2s' }} />
              <div style={{ position: 'absolute', left: -6, top: -6, width: 12, height: 12, borderRadius: 999, background: K.dot, border: '2px solid #fff', boxShadow: '0 0 0 2px ' + K.dot }} />
              <button type="button" onClick={() => kies(i)} aria-expanded={open} aria-label={mo.when + ': ' + mo.title}
                onFocus={() => toon(i)} onBlur={() => { if (!vast) setActief(null); }}
                style={{ position: 'absolute', left: align === 'left' ? -8 : align === 'right' ? 'auto' : 0, right: align === 'right' ? -8 : 'auto', transform: align === 'center' ? 'translateX(-50%)' : 'none',
                  top: top ? -(stem + 30) : stem + 8, whiteSpace: 'nowrap', border: 0, cursor: 'pointer', font: 'inherit',
                  display: 'inline-flex', alignItems: 'center', gap: 7, padding: '5px 11px', borderRadius: 999, background: open ? K.bg : '#fff', color: open ? K.fg : 'var(--ink)',
                  boxShadow: open ? 'var(--shadow-card)' : '0 0 0 1px var(--border)', fontSize: 12.5, fontWeight: 700, transition: 'background .2s, color .2s', height: 28 }}>
                <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.05em', textTransform: 'uppercase', color: open ? 'rgba(255,255,255,.75)' : K.dot === 'var(--ink)' ? 'var(--fg3)' : K.dot }}>{mo.when}</span>
                {mo.title}
              </button>
              {open && (
                <div style={{ position: 'absolute', zIndex: 30, left: align === 'left' ? -8 : align === 'right' ? 'auto' : 0, right: align === 'right' ? -8 : 'auto', top: top ? -(stem + 30 + 8) : stem + 8 + 36, transform: (align === 'center' ? 'translateX(-50%) ' : '') + (top ? 'translateY(-100%)' : '') }}>
                  {popover(mo)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  const mobiel = (
    <div data-reveal style={{ marginTop: 30, position: 'relative', paddingLeft: 26 }}>
      <div style={{ position: 'absolute', left: 7, top: 6, bottom: 6, width: 3, borderRadius: 2, background: 'linear-gradient(to bottom, var(--mint) 0%, var(--mint) 58%, var(--border-strong) 58%)' }} />
      {L.momenten.map((mo, i) => {
        const K = HN_KIND[mo.kind];
        const faseKop = i === 0 ? L.fases[0][0] : mo.pos >= 50 && L.momenten[i - 1].pos < 50 ? L.fases[1][0] : null;
        return (
          <div key={i}>
            {faseKop && <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: i === 0 ? 'var(--mint-deep)' : 'var(--fg3)', margin: i === 0 ? '0 0 12px' : '22px 0 12px' }}>{faseKop}</div>}
            <div style={{ position: 'relative', marginBottom: 14 }}>
              <div style={{ position: 'absolute', left: -25, top: 14, width: 13, height: 13, borderRadius: 999, background: K.dot, border: '2px solid #fff', boxShadow: '0 0 0 2px ' + K.dot }} />
              <div className="card" style={{ padding: '12px 14px', borderRadius: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: '#fff', background: K.bg, padding: '3px 8px', borderRadius: 999 }}>{mo.when}</span>
                  <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink)' }}>{mo.title}</span>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--fg2)', marginTop: 6 }}><span style={{ fontWeight: 700 }}>Trigger:</span> {mo.trigger}</div>
                <div style={{ fontSize: 13.5, lineHeight: 1.5, color: 'var(--fg3)', marginTop: 4 }}>{mo.detail}</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <section className="section section-soft" style={{ padding: m ? '44px 0 0' : '72px 0 0' }}>
      <div className="wrap">
        {kop}
        {m ? mobiel : desktop}
        <div data-reveal-stagger style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : '1fr 1fr', gap: m ? 14 : 20, marginTop: m ? 28 : 36, maxWidth: 900, marginLeft: 'auto', marginRight: 'auto' }}>
          {L.resultaat.map((r, i) => (
            <div key={i} className="card" style={{ padding: m ? 20 : 24, transitionDelay: (i * 0.08) + 's' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 22, fontWeight: 700, color: 'var(--fg3)', textDecoration: 'line-through', textDecorationColor: 'var(--danger)', fontVariantNumeric: 'tabular-nums' }}>{r.van}</span>
                <Icon data-lucide="arrow-right" style={{ width: 18, height: 18, color: 'var(--fg3)', alignSelf: 'center' }}></Icon>
                <span style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-.03em', color: 'var(--mint-deep)', fontVariantNumeric: 'tabular-nums' }}>{r.naar}</span>
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--fg2)', marginTop: 4 }}>{r.lbl}</div>
              <p style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--fg3)', marginTop: 8 }}>{r.sub}</p>
            </div>
          ))}
        </div>
        <div data-reveal style={{ textAlign: 'center', marginTop: 24 }}>
          <a href={lnk(L.link.href)} className="btn-soft">{L.link.label}<Icon data-lucide="arrow-right"></Icon></a>
        </div>
      </div>
      <Verbinder label={L.volgende} soft />
    </section>
  );
}

/* Stap 3: het ex-lid. De lijn die normaal doodloopt wordt een cirkel met zes
   stations. Klik of hover op een station, het detail staat ernaast. */
function LisaCirkel() {
  useReveal();
  useLucide();
  const m = useIsMobile(900);
  const E = HN.lisa.exlid;
  const N = E.stations.length;
  const [actief, setActief] = React.useState(0);
  const [handmatig, setHandmatig] = React.useState(false);
  React.useEffect(() => {
    if (handmatig) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setActief((a) => (a + 1) % (N + 1)), 3200);
    return () => clearInterval(t);
  }, [handmatig, N]);
  const kies = (i) => { setHandmatig(true); setActief(i); };

  const cx = 280, cy = 280, r = 185;
  const pt = (i, rad = r) => { const a = (-90 + i * (360 / N)) * Math.PI / 180; return [cx + rad * Math.cos(a), cy + rad * Math.sin(a)]; };
  const [x0, y0] = pt(0);
  const rond = actief >= N;
  const k = rond ? N : actief;
  let arc = null;
  if (k > 0 && k < N) { const [x1, y1] = pt(k); arc = `M ${x0} ${y0} A ${r} ${r} 0 ${k * (360 / N) > 180 ? 1 : 0} 1 ${x1} ${y1}`; }
  const [bx, by] = pt(1);
  const st = rond ? { title: 'De cirkel is rond', body: E.slot } : E.stations[actief];

  const svg = (
    <svg viewBox="-50 -10 660 580" style={{ width: '100%', maxWidth: 520, height: 'auto', display: 'block', margin: '0 auto' }} role="img" aria-label="De reis van een ex-lid terug naar lid, als cirkel">
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--border-strong)" strokeWidth="4" strokeDasharray="4 12" />
      {rond && <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--mint)" strokeWidth="6" />}
      {arc && <path d={arc} fill="none" stroke="var(--mint)" strokeWidth="6" strokeLinecap="round" style={{ transition: 'd .4s' }} />}
      {k >= 1 && (
        <g>
          <path d={`M ${bx + 10} ${by - 8} C ${bx + 60} ${by - 40}, ${bx + 90} ${by - 70}, ${bx + 100} ${by - 100}`} fill="none" stroke="var(--mint-deep)" strokeWidth="4" strokeLinecap="round" strokeDasharray="1 9" />
          <text x={bx + 70} y={by - 112} textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--mint-deep)" fontFamily="inherit">blijft: semi-PT</text>
        </g>
      )}
      {E.stations.map((s, i) => {
        const [x, y] = pt(i); const [lx, ly] = pt(i, r + 44);
        const aan = rond || i <= actief;
        const nu = !rond && i === actief;
        const anchor = Math.abs(lx - cx) < 20 ? 'middle' : lx > cx ? 'start' : 'end';
        return (
          <g key={i} onClick={() => kies(i)} onMouseEnter={() => kies(i)} style={{ cursor: 'pointer' }}>
            <circle cx={x} cy={y} r={nu ? 15 : 11} fill={aan ? 'var(--mint)' : '#fff'} stroke={aan ? 'var(--mint)' : 'var(--border-strong)'} strokeWidth="4" style={{ transition: 'r .2s, fill .2s' }} />
            {nu && <circle cx={x} cy={y} r="24" fill="none" stroke="var(--mint)" strokeWidth="2" opacity=".45" />}
            <text x={anchor === 'middle' ? lx : lx} y={ly + 5} textAnchor={anchor} fontSize="15" fontWeight={nu ? 800 : 600} fill={aan ? 'var(--ink)' : 'var(--fg3)'} fontFamily="inherit">{s.lbl}</text>
            <circle cx={x} cy={y} r="30" fill="transparent" />
          </g>
        );
      })}
    </svg>
  );

  const detail = (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 18 }}>
        {E.stations.map((s, i) => (
          <button key={i} type="button" onClick={() => kies(i)} aria-pressed={!rond && actief === i}
            style={{ font: 'inherit', fontSize: 12.5, fontWeight: 700, padding: '6px 12px', borderRadius: 999, cursor: 'pointer', border: '1px solid ' + (!rond && actief === i ? 'var(--mint)' : 'var(--border)'), background: !rond && actief === i ? 'var(--mint)' : '#fff', color: !rond && actief === i ? '#fff' : 'var(--fg2)', transition: 'background .2s' }}>{i + 1}. {s.lbl}</button>
        ))}
        <button type="button" onClick={() => kies(N)} aria-pressed={rond}
          style={{ font: 'inherit', fontSize: 12.5, fontWeight: 700, padding: '6px 12px', borderRadius: 999, cursor: 'pointer', border: '1px solid ' + (rond ? 'var(--ink)' : 'var(--border)'), background: rond ? 'var(--ink)' : '#fff', color: rond ? '#fff' : 'var(--fg2)' }}>rond</button>
      </div>
      <div className="card" style={{ padding: m ? 20 : 26, minHeight: m ? 0 : 250 }}>
        <div className="eyebrow" style={{ fontSize: 12.5 }}>{rond ? 'Lead, lid, ex-lid, lid' : 'Station ' + (actief + 1) + ' van ' + N}</div>
        <h3 style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-.02em', color: 'var(--ink)', marginTop: 8 }}>{st.title}</h3>
        <p style={{ fontSize: 15.5, lineHeight: 1.6, color: 'var(--fg2)', marginTop: 10 }}>{st.body}</p>
        {st.quote && (
          <div style={{ marginTop: 14, display: 'inline-block', maxWidth: '100%', background: 'var(--mint-tint)', border: '1px solid rgba(16,185,129,.3)', borderRadius: '14px 14px 14px 4px', padding: '10px 14px', fontSize: 14, lineHeight: 1.5, color: 'var(--fg1)' }}>{st.quote}</div>
        )}
        {st.zijpad && <p style={{ fontSize: 13.5, color: 'var(--mint-deep)', fontWeight: 600, marginTop: 10 }}>{st.zijpad}</p>}
      </div>
    </div>
  );

  return (
    <section className="section section-soft" style={{ padding: m ? '52px 0 60px' : '88px 0 100px' }}>
      <div className="wrap">
        <div data-reveal style={{ maxWidth: 760, margin: '0 auto', textAlign: 'center' }}>
          <div className="eyebrow" style={{ marginBottom: 16 }}>{E.eyebrow}</div>
          <h2 style={{ fontSize: 'clamp(26px,3.2vw,40px)', fontWeight: 800, letterSpacing: '-.025em', color: 'var(--ink)' }}>{E.title}</h2>
          <p style={{ fontSize: m ? 15.5 : 17, lineHeight: 1.6, color: 'var(--fg3)', marginTop: 14 }}>{E.sub}</p>
        </div>
        <div data-reveal style={{ display: 'flex', flexDirection: m ? 'column' : 'row', gap: m ? 20 : 48, alignItems: 'center', marginTop: m ? 26 : 44 }}>
          <div style={{ flex: '0 0 auto', width: m ? '100%' : 500 }}>{svg}</div>
          {detail}
        </div>
      </div>
    </section>
  );
}

/* Vaste logowand met alle klanten, in kleur en in hetzelfde kader. */
function KlantLogos() {
  useReveal();
  const m = useIsMobile();
  const logos = GOP.klanten.trusted;
  return (
    <section className="section" style={{ background: '#fff', padding: m ? '48px 0 8px' : '80px 0 16px' }}>
      <div className="wrap">
        <div data-reveal style={{ textAlign: 'center', maxWidth: 720, margin: '0 auto' }}>
          <div className="eyebrow" style={{ marginBottom: 16 }}>Klanten</div>
          <h2 style={{ fontSize: 'clamp(26px,3.4vw,42px)', fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1.06, color: 'var(--ink)' }}>Deze {logos.length} gyms draaien nu op GymOps.</h2>
          <p style={{ fontSize: m ? 16 : 18, lineHeight: 1.6, color: 'var(--fg2)', marginTop: 14 }}>Van CrossFit-boxen tot calisthenics en small group, in Nederland en België. Allemaal ingericht en begeleid door Jeroen en Bart.</p>
        </div>
        <div data-reveal-stagger style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: m ? 10 : 14, marginTop: m ? 26 : 40, maxWidth: 1000, marginLeft: 'auto', marginRight: 'auto' }}>
          {logos.map((l, i) => (
            <a key={i} href={l.url} target="_blank" rel="noopener noreferrer" title={l.name} aria-label={l.name} className="klant-logo" style={{ width: m ? 'calc(50% - 5px)' : 176, height: m ? 84 : 96, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: m ? '14px 18px' : '18px 24px', transitionDelay: (i * 0.04) + 's' }}>
              <img src={GO.A + l.src} alt={l.name} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', display: 'block', transform: l.scale ? `scale(${l.scale})` : undefined }} />
            </a>
          ))}
        </div>
        <div data-reveal style={{ textAlign: 'center', marginTop: m ? 22 : 30 }}>
          <a href="/klanten" className="btn-soft">lees wat ze erover zeggen<Icon data-lucide="arrow-right"></Icon></a>
        </div>
      </div>
    </section>
  );
}

function LisaSlot() {
  useReveal();
  useLucide();
  const m = useIsMobile();
  return (
    <section className="section" style={{ background: '#fff', padding: m ? '40px 0 56px' : '64px 0 88px' }}>
      <div className="wrap">
        <div data-reveal style={{ display: 'flex', gap: 16, alignItems: 'flex-start', maxWidth: 760, margin: '0 auto', padding: m ? '18px 20px' : '24px 28px', borderRadius: 18, background: 'var(--mint-tint)', border: '1px solid rgba(16,185,129,.25)' }}>
          <div className="icon-chip" style={{ width: 44, height: 44, borderRadius: 13, background: '#fff' }}><Icon data-lucide="circle-check-big" style={{ width: 20, height: 20, color: 'var(--mint-deep)' }}></Icon></div>
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: 'var(--mint-deep)' }}>Wat elke stap gemeen heeft</div>
            <p style={{ fontSize: m ? 15.5 : 17, lineHeight: 1.6, color: 'var(--fg1)', fontWeight: 500, marginTop: 6 }}>{HN.lisa.slot}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function NietDownloaden() {
  useReveal();
  useLucide();
  const m = useIsMobile();
  const D = HN.download;
  const faces = GOP.overons.founders;
  return (
    <section className="section section-soft" style={{ padding: m ? '54px 0' : '96px 0' }}>
      <div className="wrap">
        <div data-reveal style={{ textAlign: 'center', maxWidth: 820, margin: '0 auto' }}>
          <div className="eyebrow" style={{ marginBottom: 22 }}>{D.eyebrow}</div>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 22 }}>
            {faces.map((p, i) => (
              <img key={i} src={GO.A + p.photo} alt={p.name} style={{ width: 76, height: 76, borderRadius: 999, objectFit: 'cover', border: '3px solid #fff', boxShadow: 'var(--shadow-card)', marginLeft: i ? -14 : 0, position: 'relative', zIndex: 2 - i }} />
            ))}
          </div>
          <h2 style={{ fontSize: 'clamp(30px,4.4vw,54px)', fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1.04, color: 'var(--ink)' }}>{D.title[0]}<br /><span style={{ color: 'var(--mint-deep)' }}>{D.title[1]}</span></h2>
        </div>
        <div data-reveal-stagger style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : 'repeat(3, 1fr)', gap: m ? 14 : 20, marginTop: m ? 34 : 52 }}>
          {D.cards.map((c, i) => (
            <div key={i} className="card" style={{ padding: m ? 22 : 26, transitionDelay: (i * 0.08) + 's' }}>
              <div className="eyebrow" style={{ fontSize: 12.5 }}>{c.k}</div>
              <p style={{ fontSize: 17, lineHeight: 1.5, color: 'var(--fg1)', fontWeight: 500, marginTop: 12 }}>{c.b}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* Bart en Jeroen, kort. Doorlink naar Over ons voor het hele verhaal. */
function Oprichters() {
  useReveal();
  useLucide();
  const m = useIsMobile();
  const O = HN.oprichters;
  const lnk = (h) => route(h);
  return (
    <section className="section section-soft" style={{ padding: m ? '48px 0' : '80px 0' }}>
      <div className="wrap">
        <div data-reveal style={{ textAlign: 'center', maxWidth: 760, margin: '0 auto' }}>
          <div className="eyebrow" style={{ marginBottom: 16 }}>{O.eyebrow}</div>
          <h2 style={{ fontSize: 'clamp(26px,3.4vw,42px)', fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1.06, color: 'var(--ink)' }}>{O.title}</h2>
        </div>
        <div data-reveal-stagger style={{ display: 'grid', gridTemplateColumns: m ? '1fr' : '1fr 1fr', gap: m ? 14 : 20, marginTop: m ? 28 : 40, maxWidth: 960, marginLeft: 'auto', marginRight: 'auto' }}>
          {O.people.map((p, i) => (
            <div key={i} className="card" style={{ padding: m ? 20 : 24, display: 'flex', gap: 18, alignItems: 'flex-start', transitionDelay: (i * 0.08) + 's' }}>
              <img src={GO.A + p.photo} alt={p.name} style={{ width: m ? 64 : 84, height: m ? 64 : 84, borderRadius: 999, objectFit: 'cover', flexShrink: 0, border: '3px solid #fff', boxShadow: 'var(--shadow-card)' }} />
              <div>
                <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-.02em', color: 'var(--ink)' }}>{p.name}</div>
                <div className="eyebrow" style={{ fontSize: 12, marginTop: 2 }}>{p.role}</div>
                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {p.tekst.map((t, k) => (
                    <p key={k} style={{ fontSize: 14.5, lineHeight: 1.6, color: 'var(--fg2)' }}>{(k === 0 ? '“' : '') + t + (k === p.tekst.length - 1 ? '”' : '')}</p>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
        <div data-reveal style={{ textAlign: 'center', marginTop: 24 }}>
          <a href={lnk(O.link.href)} className="btn-ghost">{O.link.label}<Icon data-lucide="arrow-right"></Icon></a>
        </div>
      </div>
    </section>
  );
}

function EenSysteem() {
  useReveal();
  useLucide();
  const m = useIsMobile();
  const S = HN.systeem;
  const I = GO.integrations;
  const lnk = (h) => route(h);
  const col = (c, ok) => (
    <div data-reveal style={{ flex: 1, minWidth: 0, padding: m ? '22px 20px' : '28px 30px', borderRadius: 20, background: ok ? 'rgba(52,211,153,.10)' : 'var(--surface-dark-2)', border: '1px solid ' + (ok ? 'rgba(52,211,153,.35)' : 'var(--border-on-dark)') }}>
      <div className="eyebrow eyebrow-dark" style={{ fontSize: 12.5, color: ok ? 'var(--mint-light)' : 'rgba(255,255,255,.5)' }}>{c.lbl}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 16 }}>
        {c.items.map((t, i) => (
          <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 15, lineHeight: 1.5, color: ok ? '#fff' : 'rgba(255,255,255,.75)' }}>
            <Icon data-lucide={ok ? 'check' : 'x'} style={{ width: 16, height: 16, marginTop: 4, flexShrink: 0, color: ok ? 'var(--mint-light)' : 'rgba(255,255,255,.35)' }}></Icon>
            <span>{t}</span>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 22, paddingTop: 16, borderTop: '1px solid var(--border-on-dark)' }}>
        <div style={{ fontSize: m ? 17 : 19, fontWeight: 700, letterSpacing: '-.01em', lineHeight: 1.4, color: ok ? 'var(--mint-light)' : '#fff' }}>{c.tot}</div>
      </div>
    </div>
  );
  return (
    <section className="section section-dark" style={{ padding: m ? '56px 0' : '96px 0' }}>
      <div className="wrap">
        <div data-reveal style={{ textAlign: 'center', maxWidth: 820, margin: '0 auto' }}>
          <div className="eyebrow eyebrow-dark" style={{ marginBottom: 18 }}>{S.eyebrow}</div>
          <h2 style={{ fontSize: 'clamp(30px,4.4vw,54px)', fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1.04, color: '#fff' }}>{S.title[0]}<br /><span style={{ color: 'var(--mint-light)' }}>{S.title[1]}</span></h2>
        </div>
        <div style={{ display: 'flex', flexDirection: m ? 'column' : 'row', gap: m ? 14 : 20, maxWidth: 1000, margin: (m ? 34 : 52) + 'px auto 0' }}>
          {col(S.zonder, false)}
          {col(S.met, true)}
        </div>
      </div>
    </section>
  );
}

function RoutekaartCta() {
  useReveal();
  useLucide();
  const m = useIsMobile();
  const C = HN.cta;
  return (
    <section style={{ background: '#fff', padding: m ? '44px 0 96px' : '80px 0 96px' }}>
      <div className="wrap">
        <div data-reveal style={{ position: 'relative', overflow: 'hidden', background: 'var(--ink)', borderRadius: 28, padding: m ? '48px 24px' : '72px 48px', textAlign: 'center' }}>
          <div style={{ position: 'absolute', bottom: -160, left: '50%', transform: 'translateX(-50%)', width: 640, height: 400, borderRadius: '50%', background: 'radial-gradient(circle, rgba(16,185,129,.28), transparent 60%)', filter: 'blur(20px)', pointerEvents: 'none' }} />
          <div className="eyebrow eyebrow-dark" style={{ position: 'relative', marginBottom: 16 }}>{C.eyebrow}</div>
          <h2 style={{ position: 'relative', fontSize: 'clamp(30px,3.6vw,48px)', fontWeight: 800, letterSpacing: '-.03em', color: '#fff', maxWidth: 680, margin: '0 auto' }}>{C.title}</h2>
          <p style={{ position: 'relative', fontSize: 18, color: 'rgba(255,255,255,.7)', maxWidth: 560, margin: '18px auto 0' }}>{C.sub}</p>
          <div style={{ position: 'relative', display: 'flex', flexWrap: 'wrap', gap: 14, justifyContent: 'center', marginTop: 34 }}>
            <a href={BOOKING_URL} onClick={openLeadFormClick} className="btn btn-primary">{C.primary}<Icon data-lucide="arrow-right"></Icon></a>
          </div>
          <p style={{ position: 'relative', fontSize: 15, color: 'rgba(255,255,255,.6)', marginTop: 22 }}>Net als <a href="/klanten" style={{ color: '#fff', textDecoration: 'underline', textUnderlineOffset: 3 }}>{GOP.klanten.trusted.length} andere gyms</a> in Nederland en België.</p>
        </div>
      </div>
    </section>
  );
}

function StartVragen() {
  useReveal();
  useStartAnchor();
  return (
    <section className="section" id="starten" style={{ scrollMarginTop: 90 }}>
      <div className="wrap" style={{ maxWidth: 760 }}>
        <SectionHead eyebrow="Starten met GymOps" title="Wat betekent dit voor jouw gym?"
          sub="GymOps werkt ook zonder SportBit. Wij richten het systeem in en helpen je team ermee werken." max={620} />
        <div data-reveal style={{ marginTop: 36, borderTop: '1px solid var(--border)' }}>
          {STARTEN.faqs.map((f) => <Faq key={f.q} q={f.q} a={f.a} />)}
        </div>
        <div data-reveal style={{ marginTop: 24, textAlign: 'center' }}>
          <a href="/prijzen#starten" className="btn-ghost">Bekijk hoe we je gym inrichten<Icon data-lucide="arrow-right" /></a>
        </div>
      </div>
    </section>
  );
}

function HomeNieuwPage() {
  useReveal();
  return (
    <React.Fragment>
      <Nav />
      <HeroNieuw />
      <Opening />
      <KlantLogos />
      <ProductVoorbeeld demoUrl={BOOKING_URL} onDemoClick={openLeadFormClick} />
      <Oprichters />
      <DrieVragen />
      <RoutekaartTeaser />
      <ZoWerktHet />
      <PodcastFragment />
      <NietDownloaden />
      <StartVragen />
      <MentorTeaser />
      <RoutekaartCta />
      <CtaFooter noCta />
    </React.Fragment>
  );
}


export { Home, LeadopvolgingPage, LedenervaringPage, TeamAansturingPage, WebsitePage, PrijzenPage, KlantenPage, OverOnsPage, PrivacyPage, HomeNieuwPage, MentorschapPage, WebinarPage, WebinarCijfersPage };

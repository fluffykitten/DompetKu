import React from 'react';
import { Img, OffthreadVideo, staticFile, useCurrentFrame, interpolate, spring, useVideoConfig } from 'remotion';
import { ASSET_MANIFEST } from '../generatedAssetManifest';

export type PhoneSlot =
  | '01-dashboard'
  | '02-transactions'
  | '03-chat'
  | '04-widget'
  | '05-autosync'
  | '06-budgets'
  | '07-stats-pdf';

interface Props {
  slot: PhoneSlot;
  width?: number;
  height?: number;
}

const FONT = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

export const PhoneMockup: React.FC<Props> = ({ slot, width = 620, height = 1180 }) => {
  const entry = ASSET_MANIFEST[slot] ?? null;

  return (
    <div
      style={{
        width,
        height,
        borderRadius: 68,
        padding: 18,
        background: '#FFFFFF',
        border: '2px solid #E2E8F0',
        boxShadow: '0 40px 90px rgba(15, 23, 42, 0.14), 0 8px 24px rgba(15, 23, 42, 0.06)',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: FONT,
      }}
    >
      {/* Dynamic Island Notch */}
      <div
        style={{
          position: 'absolute',
          top: 30,
          left: '50%',
          transform: 'translateX(-50%)',
          width: 150,
          height: 34,
          borderRadius: 999,
          background: '#0F172A',
          zIndex: 10,
          opacity: 0.92,
        }}
      />

      {/* Screen */}
      <div
        style={{
          flex: 1,
          borderRadius: 52,
          overflow: 'hidden',
          background: '#F8FAFC',
          border: '1px solid #E2E8F0',
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {entry?.type === 'video' ? (
          <OffthreadVideo
            src={staticFile(entry.file)}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            muted
          />
        ) : entry?.type === 'image' ? (
          <Img
            src={staticFile(entry.file)}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <FallbackScreen slot={slot} />
        )}
      </div>
    </div>
  );
};

const FallbackScreen: React.FC<{ slot: PhoneSlot }> = ({ slot }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const cardReveal = (delay: number) => {
    const p = spring({ frame: frame - delay, fps, config: { damping: 18, stiffness: 120 } });
    return {
      opacity: p,
      transform: `translateY(${interpolate(p, [0, 1], [24, 0])}px)`,
    };
  };

  const baseWrap: React.CSSProperties = {
    flex: 1,
    padding: '84px 28px 28px',
    display: 'flex',
    flexDirection: 'column',
    gap: 18,
    background: '#F8FAFC',
    color: '#0F172A',
  };

  const card: React.CSSProperties = {
    background: '#FFFFFF',
    border: '2px solid #E2E8F0',
    borderRadius: 26,
    padding: '20px 22px',
  };

  if (slot === '01-dashboard') {
    const maskBalances = frame > 110 && frame < 195;
    return (
      <div style={baseWrap}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: 18, color: '#64748B', fontWeight: 500 }}>Good evening</div>
            <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: -0.5 }}>DompetKu</div>
          </div>
          <div style={{ fontSize: 26 }}>⚙️</div>
        </div>

        <div
          style={{
            ...cardReveal(4),
            background: 'linear-gradient(135deg, #4F46E5, #6366F1)',
            borderRadius: 32,
            padding: 28,
            color: '#FFFFFF',
            boxShadow: '0 18px 40px rgba(79, 70, 229, 0.28)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 19, opacity: 0.9 }}>
            <span>Total Balance</span>
            <span>{maskBalances ? '🙈' : '👁'}</span>
          </div>
          <div style={{ fontSize: 40, fontWeight: 800, margin: '10px 0 18px', letterSpacing: -1 }}>
            {maskBalances ? 'Rp ••••••••' : 'Rp 14.850.000'}
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1, background: 'rgba(255,255,255,0.2)', borderRadius: 16, padding: '12px 14px', fontSize: 18, fontWeight: 700 }}>
              ↓ Rp 8.0M
            </div>
            <div style={{ flex: 1, background: 'rgba(255,255,255,0.2)', borderRadius: 16, padding: '12px 14px', fontSize: 18, fontWeight: 700 }}>
              ↑ Rp 3.4M
            </div>
          </div>
        </div>

        <div style={{ ...cardReveal(12), display: 'flex', gap: 12 }}>
          {[
            { name: 'GoPay', color: '#00AED6', amt: maskBalances ? '•••' : 'Rp 650K' },
            { name: 'Bank Jago', color: '#7C3AED', amt: maskBalances ? '•••' : 'Rp 11.2M' },
            { name: 'Cash', color: '#10B981', amt: maskBalances ? '•••' : 'Rp 3.0M' },
          ].map((a) => (
            <div key={a.name} style={{ ...card, flex: 1, padding: '16px 14px', borderRadius: 22 }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: a.color }}>{a.name}</div>
              <div style={{ fontSize: 19, fontWeight: 800, marginTop: 6 }}>{a.amt}</div>
            </div>
          ))}
        </div>

        <div style={{ ...card, ...cardReveal(20), flex: 1, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 21, fontWeight: 800 }}>Recent Transactions</span>
            <span style={{ fontSize: 17, color: '#4F46E5', fontWeight: 700 }}>See all</span>
          </div>
          {[
            { icon: '☕', bg: '#FEF2F2', name: 'Kopi Kenangan', meta: 'GoPay • Coffee', amt: '-Rp 28.000', c: '#EF4444' },
            { icon: '💼', bg: '#ECFDF5', name: 'Monthly Salary', meta: 'Bank Jago • Income', amt: '+Rp 8.000.000', c: '#10B981' },
            { icon: '⚡', bg: '#EEF2FF', name: 'PLN Token', meta: "Livin' • Bills", amt: '-Rp 250.000', c: '#EF4444' },
            { icon: '🍜', bg: '#FEF2F2', name: 'Bakmi GM', meta: 'ShopeePay • Food', amt: '-Rp 75.000', c: '#EF4444' },
          ].map((tx) => (
            <div key={tx.name} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ width: 52, height: 52, borderRadius: 16, background: tx.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24 }}>
                {tx.icon}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 19, fontWeight: 700 }}>{tx.name}</div>
                <div style={{ fontSize: 15, color: '#64748B', marginTop: 2 }}>{tx.meta}</div>
              </div>
              <div style={{ fontSize: 19, fontWeight: 800, color: tx.c }}>{tx.amt}</div>
            </div>
          ))}
        </div>

        <div style={{ ...cardReveal(28), background: '#EEF2FF', border: '2px solid #C7D2FE', borderRadius: 20, padding: '14px 18px', fontSize: 17, fontWeight: 700, color: '#4F46E5', textAlign: 'center' }}>
          {maskBalances ? 'Privacy Mode ON — All balances hidden' : 'Tap eye icon to hide all balances'}
        </div>
      </div>
    );
  }

  if (slot === '03-chat') {
    const msgs = [
      { role: 'user', text: 'kopi 28k gopay', delay: 8 },
      { role: 'bot', title: 'Saved Expense ✓', text: 'Rp 28.000 • Food › Coffee\nWallet: GoPay', delay: 28 },
      { role: 'user', text: 'transfer 500k jago ke gopay', delay: 62 },
      { role: 'bot', title: 'Saved Transfer ✓', text: 'Rp 500.000\nBank Jago → GoPay', delay: 84 },
      { role: 'user', text: 'gaji 8jt jago', delay: 118 },
      { role: 'bot', title: 'Saved Income ✓', text: '+Rp 8.000.000 • Salary', delay: 138 },
    ];
    return (
      <div style={baseWrap}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: 28, fontWeight: 800 }}>Chat Entry</div>
          <div style={{ width: 42, height: 42, borderRadius: 999, background: '#EEF2FF', color: '#4F46E5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 800 }}>?</div>
        </div>

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 14, justifyContent: 'center' }}>
          {msgs.map((m, i) => {
            if (frame < m.delay) return null;
            const p = spring({ frame: frame - m.delay, fps, config: { damping: 16, stiffness: 140 } });
            const isUser = m.role === 'user';
            return (
              <div
                key={i}
                style={{
                  alignSelf: isUser ? 'flex-end' : 'flex-start',
                  maxWidth: '86%',
                  padding: '16px 20px',
                  borderRadius: 24,
                  borderBottomRightRadius: isUser ? 6 : 24,
                  borderBottomLeftRadius: isUser ? 24 : 6,
                  background: isUser ? '#4F46E5' : '#FFFFFF',
                  color: isUser ? '#FFFFFF' : '#0F172A',
                  border: isUser ? 'none' : '2px solid #E2E8F0',
                  fontSize: 20,
                  lineHeight: 1.4,
                  whiteSpace: 'pre-line',
                  opacity: p,
                  transform: `translateY(${interpolate(p, [0, 1], [18, 0])}px) scale(${interpolate(p, [0, 1], [0.95, 1])})`,
                }}
              >
                {m.title && <div style={{ fontWeight: 800, color: '#059669', marginBottom: 4 }}>{m.title}</div>}
                {m.text}
              </div>
            );
          })}
        </div>

        {/* 2x1 Widget Callout Pill */}
        <div
          style={{
            ...cardReveal(150),
            background: '#FFFFFF',
            border: '2px solid #C7D2FE',
            borderRadius: 999,
            padding: '14px 20px',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            boxShadow: '0 10px 26px rgba(79, 70, 229, 0.16)',
          }}
        >
          <div style={{ width: 42, height: 42, borderRadius: 999, background: '#4F46E5', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>💬</div>
          <div>
            <div style={{ fontSize: 18, fontWeight: 800 }}>2×1 Quick-Chat Widget</div>
            <div style={{ fontSize: 14, color: '#64748B' }}>Log straight from home screen</div>
          </div>
        </div>
      </div>
    );
  }

  if (slot === '05-autosync') {
    return (
      <div style={baseWrap}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: 28, fontWeight: 800 }}>Pending Inbox</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: '#4F46E5' }}>Approve All</div>
        </div>

        <div style={{ ...cardReveal(10), background: '#EEF2FF', border: '2px solid #C7D2FE', borderRadius: 26, padding: 22 }}>
          <div style={{ fontSize: 20, fontWeight: 800, color: '#4F46E5' }}>⇄ Transfer Detected</div>
          <div style={{ fontSize: 18, color: '#334155', margin: '8px 0 14px' }}>Bank Jago → GoPay • Rp 500.000</div>
          <div style={{ display: 'inline-block', background: '#4F46E5', color: '#FFFFFF', padding: '10px 18px', borderRadius: 14, fontSize: 17, fontWeight: 700 }}>
            Merge as Transfer
          </div>
        </div>

        {[
          { app: 'GoPay', color: '#00AED6', bg: '#ECFEFF', title: 'Warung Nusantara', amt: '-Rp 35.000', time: 'Just now', d: 22 },
          { app: 'ShopeePay', color: '#EE4D2D', bg: '#FFF1F2', title: 'Indomaret Point', amt: '-Rp 42.500', time: '12m ago', d: 34 },
          { app: "Livin' Mandiri", color: '#005BAA', bg: '#EFF6FF', title: 'PLN Listrik', amt: '-Rp 250.000', time: '38m ago', d: 46 },
          { app: 'Bank Jago', color: '#7C3AED', bg: '#F5F3FF', title: 'GrabFood', amt: '-Rp 61.000', time: '1h ago', d: 58 },
        ].map((item) => (
          <div key={item.app} style={{ ...card, ...cardReveal(item.d) }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 16, fontWeight: 800, color: item.color, background: item.bg, padding: '5px 12px', borderRadius: 10 }}>
                {item.app}
              </span>
              <span style={{ fontSize: 16, color: '#94A3B8' }}>{item.time}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
              <span style={{ fontSize: 21, fontWeight: 800 }}>{item.title}</span>
              <span style={{ fontSize: 21, fontWeight: 800, color: '#EF4444' }}>{item.amt}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 14, paddingTop: 12, borderTop: '1px solid #F1F5F9' }}>
              <span style={{ fontSize: 16, color: '#64748B', fontWeight: 600, padding: '6px 12px' }}>Dismiss</span>
              <span style={{ fontSize: 16, color: '#FFFFFF', background: '#4F46E5', fontWeight: 700, padding: '6px 18px', borderRadius: 10 }}>Approve</span>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (slot === '06-budgets') {
    const barW = (pct: number, delay: number) =>
      `${Math.round(pct * interpolate(spring({ frame: frame - delay, fps, config: { damping: 20, stiffness: 80 } }), [0, 1], [0, 1]))}%`;

    return (
      <div style={baseWrap}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: 28, fontWeight: 800 }}>December Budgets</div>
          <div style={{ fontSize: 24 }}>⚙️</div>
        </div>

        <div style={{ ...card, ...cardReveal(6) }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 24, fontWeight: 800 }}>🧾 Bills</span>
            <span style={{ fontSize: 19, fontWeight: 800, color: '#D97706', background: '#FFFBEB', padding: '4px 12px', borderRadius: 999 }}>82% Warning</span>
          </div>
          <div style={{ fontSize: 18, color: '#64748B', marginTop: 6 }}>Rp 820.000 / Rp 1.000.000</div>
          <div style={{ height: 14, borderRadius: 999, background: '#E2E8F0', marginTop: 12, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: barW(82, 12), borderRadius: 999, background: '#F59E0B' }} />
          </div>

          <div style={{ marginTop: 22, paddingLeft: 18, borderLeft: '4px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: 18 }}>
            {[
              { name: '⚡ Electricity', label: '450K / 500K', pct: 90, color: '#EF4444', d: 22 },
              { name: '📶 Internet', label: '250K / 300K', pct: 83, color: '#F59E0B', d: 30 },
              { name: '🎬 Streaming', label: '120K / 200K', pct: 60, color: '#10B981', d: 38 },
            ].map((sub) => (
              <div key={sub.name}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 19, fontWeight: 700 }}>
                  <span>{sub.name}</span>
                  <span style={{ color: '#64748B', fontWeight: 600 }}>{sub.label}</span>
                </div>
                <div style={{ height: 11, borderRadius: 999, background: '#E2E8F0', marginTop: 8, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: barW(sub.pct, sub.d), borderRadius: 999, background: sub.color }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ ...card, ...cardReveal(40) }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 23, fontWeight: 800 }}>🍽 Food &amp; Drinks</span>
            <span style={{ fontSize: 19, fontWeight: 800, color: '#059669' }}>54%</span>
          </div>
          <div style={{ fontSize: 18, color: '#64748B', marginTop: 6 }}>Rp 810.000 / Rp 1.500.000</div>
          <div style={{ height: 14, borderRadius: 999, background: '#E2E8F0', marginTop: 12, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: barW(54, 46), borderRadius: 999, background: '#10B981' }} />
          </div>
        </div>

        <div style={{ ...card, ...cardReveal(54) }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 23, fontWeight: 800 }}>🚗 Transport</span>
            <span style={{ fontSize: 19, fontWeight: 800, color: '#4F46E5' }}>35%</span>
          </div>
          <div style={{ fontSize: 18, color: '#64748B', marginTop: 6 }}>Rp 210.000 / Rp 600.000</div>
          <div style={{ height: 14, borderRadius: 999, background: '#E2E8F0', marginTop: 12, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: barW(35, 60), borderRadius: 999, background: '#4F46E5' }} />
          </div>
        </div>
      </div>
    );
  }

  // 07-stats-pdf (and default)
  const bars = [
    { m: 'Aug', inc: 68, exp: 44 },
    { m: 'Sep', inc: 74, exp: 52 },
    { m: 'Oct', inc: 66, exp: 38 },
    { m: 'Nov', inc: 78, exp: 48 },
    { m: 'Dec', inc: 84, exp: 42 },
  ];
  return (
    <div style={baseWrap}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontSize: 28, fontWeight: 800 }}>Statistics</div>
        <div style={{ fontSize: 18, fontWeight: 700, color: '#4F46E5' }}>Export</div>
      </div>

      <div style={{ ...card, ...cardReveal(6) }}>
        <div style={{ fontSize: 21, fontWeight: 800, marginBottom: 14 }}>6-Month Cash Flow</div>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around', height: 220, paddingTop: 10 }}>
          {bars.map((b, i) => {
            const p = spring({ frame: frame - (12 + i * 6), fps, config: { damping: 16, stiffness: 110 } });
            return (
              <div key={b.m} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, height: '100%', justifyContent: 'flex-end' }}>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: '100%' }}>
                  <div style={{ width: 22, height: `${b.inc * p}%`, borderRadius: '8px 8px 0 0', background: '#10B981' }} />
                  <div style={{ width: 22, height: `${b.exp * p}%`, borderRadius: '8px 8px 0 0', background: '#EF4444' }} />
                </div>
                <span style={{ fontSize: 16, color: '#64748B', fontWeight: 600 }}>{b.m}</span>
              </div>
            );
          })}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 22, marginTop: 16, fontSize: 16, fontWeight: 700 }}>
          <span style={{ color: '#10B981' }}>● Income</span>
          <span style={{ color: '#EF4444' }}>● Expense</span>
        </div>
      </div>

      <div style={{ ...card, ...cardReveal(30), display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ fontSize: 21, fontWeight: 800 }}>Top Categories</div>
        {[
          { name: '🍽 Food & Drinks', pct: '38%', color: '#EF4444', w: 38 },
          { name: '🧾 Bills & Utilities', pct: '29%', color: '#F59E0B', w: 29 },
          { name: '🚗 Transport', pct: '17%', color: '#4F46E5', w: 17 },
        ].map((c) => (
          <div key={c.name}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 19, fontWeight: 700 }}>
              <span>{c.name}</span>
              <span>{c.pct}</span>
            </div>
            <div style={{ height: 10, borderRadius: 999, background: '#E2E8F0', marginTop: 7, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${c.w * 2}%`, borderRadius: 999, background: c.color }} />
            </div>
          </div>
        ))}
      </div>

      <div style={{ ...cardReveal(46), display: 'flex', gap: 16, marginTop: 'auto' }}>
        <div style={{ flex: 1, background: '#EEF2FF', border: '2px solid #C7D2FE', borderRadius: 22, padding: '22px 16px', textAlign: 'center' }}>
          <div style={{ fontSize: 28 }}>📄</div>
          <div style={{ fontSize: 19, fontWeight: 800, color: '#4F46E5', marginTop: 6 }}>Modern PDF</div>
        </div>
        <div style={{ flex: 1, background: '#ECFDF5', border: '2px solid #A7F3D0', borderRadius: 22, padding: '22px 16px', textAlign: 'center' }}>
          <div style={{ fontSize: 28 }}>📊</div>
          <div style={{ fontSize: 19, fontWeight: 800, color: '#059669', marginTop: 6 }}>Excel .xlsx</div>
        </div>
      </div>
    </div>
  );
};

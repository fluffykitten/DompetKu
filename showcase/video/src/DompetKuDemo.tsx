import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { APP_ICON_FILE, MUSIC_FILE } from './generatedAssetManifest';
import { PhoneMockup, PhoneSlot } from './components/PhoneMockup';

const FONT = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

const Background: React.FC = () => (
  <AbsoluteFill style={{ background: '#F8FAFC', overflow: 'hidden' }}>
    <div
      style={{
        position: 'absolute',
        width: 780,
        height: 780,
        borderRadius: 999,
        background: 'radial-gradient(circle, rgba(199,210,254,0.65) 0%, rgba(199,210,254,0) 70%)',
        top: -220,
        right: -200,
      }}
    />
    <div
      style={{
        position: 'absolute',
        width: 680,
        height: 680,
        borderRadius: 999,
        background: 'radial-gradient(circle, rgba(167,243,208,0.55) 0%, rgba(167,243,208,0) 70%)',
        bottom: -200,
        left: -180,
      }}
    />
  </AbsoluteFill>
);

const SceneFade: React.FC<{ durationInFrames: number; children: React.ReactNode }> = ({
  durationInFrames,
  children,
}) => {
  const frame = useCurrentFrame();
  const fadeIn = interpolate(frame, [0, 12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const fadeOut = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return <AbsoluteFill style={{ opacity: Math.min(fadeIn, fadeOut) }}>{children}</AbsoluteFill>;
};

const FeatureScene: React.FC<{
  badge: string;
  badgeColor?: string;
  badgeBg?: string;
  badgeBorder?: string;
  title: string;
  accent: string;
  caption: string;
  slot: PhoneSlot;
  durationInFrames: number;
}> = ({
  badge,
  badgeColor = '#4F46E5',
  badgeBg = '#EEF2FF',
  badgeBorder = '#C7D2FE',
  title,
  accent,
  caption,
  slot,
  durationInFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const textIn = spring({ frame, fps, config: { damping: 18, stiffness: 110 } });
  const phoneIn = spring({ frame: frame - 6, fps, config: { damping: 18, stiffness: 90 } });
  const gentleFloat = Math.sin(frame / 28) * 6;

  return (
    <SceneFade durationInFrames={durationInFrames}>
      <AbsoluteFill
        style={{
          fontFamily: FONT,
          padding: '104px 72px 84px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div
          style={{
            textAlign: 'center',
            opacity: textIn,
            transform: `translateY(${interpolate(textIn, [0, 1], [28, 0])}px)`,
          }}
        >
          <div
            style={{
              display: 'inline-block',
              padding: '10px 24px',
              borderRadius: 999,
              background: badgeBg,
              border: `2px solid ${badgeBorder}`,
              color: badgeColor,
              fontSize: 24,
              fontWeight: 800,
              letterSpacing: 1.2,
              textTransform: 'uppercase',
              marginBottom: 22,
            }}
          >
            {badge}
          </div>
          <div
            style={{
              fontSize: 64,
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: -1.8,
              color: '#0F172A',
            }}
          >
            {title}
            <br />
            <span style={{ color: '#4F46E5' }}>{accent}</span>
          </div>
        </div>

        <div
          style={{
            opacity: phoneIn,
            transform: `translateY(${interpolate(phoneIn, [0, 1], [70, 0]) + gentleFloat}px) scale(${interpolate(
              phoneIn,
              [0, 1],
              [0.92, 1]
            )})`,
          }}
        >
          <PhoneMockup slot={slot} width={600} height={1140} />
        </div>

        <div
          style={{
            textAlign: 'center',
            fontSize: 30,
            lineHeight: 1.4,
            fontWeight: 600,
            color: '#475569',
            maxWidth: 880,
            opacity: textIn,
          }}
        >
          {caption}
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

const IntroScene: React.FC<{ durationInFrames: number }> = ({ durationInFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const iconP = spring({ frame, fps, config: { damping: 14, stiffness: 110 } });
  const textP = spring({ frame: frame - 10, fps, config: { damping: 18, stiffness: 100 } });
  const pillsP = spring({ frame: frame - 22, fps, config: { damping: 18, stiffness: 100 } });

  return (
    <SceneFade durationInFrames={durationInFrames}>
      <AbsoluteFill
        style={{
          fontFamily: FONT,
          padding: '0 84px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
        }}
      >
        {APP_ICON_FILE && (
          <div
            style={{
              width: 210,
              height: 210,
              borderRadius: 56,
              overflow: 'hidden',
              border: '6px solid #FFFFFF',
              boxShadow: '0 32px 70px rgba(79, 70, 229, 0.25)',
              marginBottom: 44,
              opacity: iconP,
              transform: `scale(${interpolate(iconP, [0, 1], [0.72, 1])})`,
            }}
          >
            <Img src={staticFile(APP_ICON_FILE)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
        )}

        <div
          style={{
            opacity: textP,
            transform: `translateY(${interpolate(textP, [0, 1], [32, 0])}px)`,
          }}
        >
          <div
            style={{
              display: 'inline-block',
              padding: '10px 26px',
              borderRadius: 999,
              background: '#EEF2FF',
              border: '2px solid #C7D2FE',
              color: '#4F46E5',
              fontSize: 24,
              fontWeight: 800,
              letterSpacing: 1.5,
              textTransform: 'uppercase',
              marginBottom: 26,
            }}
          >
            Meet DompetKu
          </div>
          <div
            style={{
              fontSize: 82,
              fontWeight: 800,
              lineHeight: 1.06,
              letterSpacing: -2.4,
              color: '#0F172A',
              marginBottom: 26,
            }}
          >
            Track your money.
            <br />
            <span style={{ color: '#4F46E5' }}>Keep it private.</span>
          </div>
          <div style={{ fontSize: 34, lineHeight: 1.45, color: '#475569', fontWeight: 500 }}>
            A calm, offline Android finance app built for everyday Indonesian wallets.
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 16,
            justifyContent: 'center',
            marginTop: 52,
            opacity: pillsP,
            transform: `translateY(${interpolate(pillsP, [0, 1], [24, 0])}px)`,
          }}
        >
          {['🔒 100% Offline', '💬 Chat Logging', '⚡ Auto-Sync', '📊 PDF Reports'].map((label) => (
            <div
              key={label}
              style={{
                background: '#FFFFFF',
                border: '2px solid #E2E8F0',
                padding: '16px 28px',
                borderRadius: 999,
                fontSize: 26,
                fontWeight: 700,
                color: '#334155',
                boxShadow: '0 8px 20px rgba(15, 23, 42, 0.05)',
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

const OutroScene: React.FC<{ durationInFrames: number }> = ({ durationInFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const p = spring({ frame, fps, config: { damping: 16, stiffness: 100 } });
  const ctaP = spring({ frame: frame - 16, fps, config: { damping: 14, stiffness: 120 } });

  return (
    <SceneFade durationInFrames={durationInFrames}>
      <AbsoluteFill
        style={{
          fontFamily: FONT,
          padding: '0 84px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
        }}
      >
        {APP_ICON_FILE && (
          <div
            style={{
              width: 180,
              height: 180,
              borderRadius: 48,
              overflow: 'hidden',
              border: '6px solid #FFFFFF',
              boxShadow: '0 28px 60px rgba(79, 70, 229, 0.24)',
              marginBottom: 40,
              opacity: p,
              transform: `scale(${interpolate(p, [0, 1], [0.8, 1])})`,
            }}
          >
            <Img src={staticFile(APP_ICON_FILE)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
        )}

        <div
          style={{
            opacity: p,
            transform: `translateY(${interpolate(p, [0, 1], [28, 0])}px)`,
          }}
        >
          <div style={{ fontSize: 72, fontWeight: 800, lineHeight: 1.08, letterSpacing: -2, color: '#0F172A' }}>
            Want to try
            <br />
            <span style={{ color: '#4F46E5' }}>DompetKu?</span>
          </div>
          <div style={{ fontSize: 32, color: '#475569', marginTop: 22, lineHeight: 1.45, fontWeight: 500 }}>
            Free, offline, no sign-up, and no ads — built for everyday life.
          </div>
        </div>

        <div
          style={{
            marginTop: 54,
            background: '#4F46E5',
            color: '#FFFFFF',
            padding: '28px 54px',
            borderRadius: 999,
            fontSize: 40,
            fontWeight: 800,
            letterSpacing: -0.5,
            boxShadow: '0 22px 50px rgba(79, 70, 229, 0.34)',
            opacity: ctaP,
            transform: `scale(${interpolate(ctaP, [0, 1], [0.85, 1])})`,
          }}
        >
          💬 Message me for the APK!
        </div>

        <div
          style={{
            marginTop: 40,
            fontSize: 26,
            color: '#64748B',
            fontWeight: 600,
            opacity: ctaP,
          }}
        >
          Made by FluffyKitten · fluffykitten.dev@gmail.com
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

export const DompetKuDemo: React.FC = () => {
  const { durationInFrames } = useVideoConfig();

  return (
    <AbsoluteFill>
      <Background />

      {/* Background Ambient Music with smooth fade-in / fade-out */}
      {MUSIC_FILE && (
        <Audio
          src={staticFile(MUSIC_FILE)}
          volume={(f) =>
            interpolate(
              f,
              [0, 45, durationInFrames - 75, durationInFrames],
              [0, 0.42, 0.42, 0],
              { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
            )
          }
        />
      )}

      {/* Scene 1: Intro (0 - 5.5s) */}
      <Sequence from={0} durationInFrames={165}>
        <IntroScene durationInFrames={165} />
      </Sequence>

      {/* Scene 2: Core Daily Flow (5.5s - 13.5s) */}
      <Sequence from={165} durationInFrames={240}>
        <FeatureScene
          badge="Daily Essentials"
          title="All your wallets,"
          accent="one calm glance."
          caption="Balance Privacy, quick filter chips, swipe duplicate/undo & built-in calculator."
          slot="01-dashboard"
          durationInFrames={240}
        />
      </Sequence>

      {/* Scene 3: Chat Quick-Entry & Widget (13.5s - 21.5s) */}
      <Sequence from={405} durationInFrames={240}>
        <FeatureScene
          badge="Speed Logging"
          title="Log expenses"
          accent="like texting a friend."
          caption='Type "kopi 28k gopay" — or tap the 2×1 Quick-Chat Widget right on your home screen.'
          slot="03-chat"
          durationInFrames={240}
        />
      </Sequence>

      {/* Scene 4: Auto-Sync Notifications (21.5s - 30.5s) */}
      <Sequence from={645} durationInFrames={270}>
        <FeatureScene
          badge="Automatic Sync"
          badgeColor="#059669"
          badgeBg="#ECFDF5"
          badgeBorder="#A7F3D0"
          title="Reads bank alerts,"
          accent="stays on your phone."
          caption="GoPay, ShopeePay, Livin' by Mandiri & Bank Jago — with smart Transfer Merge."
          slot="05-autosync"
          durationInFrames={270}
        />
      </Sequence>

      {/* Scene 5: Hybrid Budgets (30.5s - 38.5s) */}
      <Sequence from={915} durationInFrames={240}>
        <FeatureScene
          badge="Smart Planning"
          badgeColor="#D97706"
          badgeBg="#FFFBEB"
          badgeBorder="#FDE68A"
          title="One parent budget,"
          accent="clear splits inside."
          caption="Break Bills into Electricity, Internet & Streaming with 80% warning alerts."
          slot="06-budgets"
          durationInFrames={240}
        />
      </Sequence>

      {/* Scene 6: Stats & Reports (38.5s - 46s) */}
      <Sequence from={1155} durationInFrames={225}>
        <FeatureScene
          badge="Insights & Exports"
          title="See your habits,"
          accent="export clean reports."
          caption="6-month Income vs. Expense trend + one-tap Modern PDF & Excel (.xlsx) exports."
          slot="07-stats-pdf"
          durationInFrames={225}
        />
      </Sequence>

      {/* Scene 7: Casual Outro (46s - 52s) */}
      <Sequence from={1380} durationInFrames={180}>
        <OutroScene durationInFrames={180} />
      </Sequence>
    </AbsoluteFill>
  );
};

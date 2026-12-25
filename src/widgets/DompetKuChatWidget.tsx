import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';

export interface ChatWidgetLabels {
  title: string;
  promptPlaceholder: string;
  emptyHint: string;
  privacyHidden: string;
}

interface DompetKuChatWidgetProps {
  recentReplies: string[];
  isHidden?: boolean;
  isCompact?: boolean;
  isDarkMode?: boolean;
  accentColor?: `#${string}`;
  labels: ChatWidgetLabels;
}

const PALETTE = {
  light: {
    surface: '#FFFFFF' as const,
    bubbleBg: '#F1F3F9' as const,
    inputBg: '#F6F7FB' as const,
    border: '#E6E8F0' as const,
    text: '#1A1A2E' as const,
    textSecondary: '#64748B' as const,
    textLight: '#94A3B8' as const,
    primary: '#6C63FF' as const,
  },
  dark: {
    surface: '#141824' as const,
    bubbleBg: '#1E2436' as const,
    inputBg: '#0B0D14' as const,
    border: '#232A3E' as const,
    text: '#F3F5FA' as const,
    textSecondary: '#94A3B8' as const,
    textLight: '#64748B' as const,
    primary: '#8B85FF' as const,
  },
};

export function DompetKuChatWidget({
  recentReplies = [],
  isHidden = false,
  isCompact = false,
  isDarkMode = false,
  accentColor,
  labels,
}: DompetKuChatWidgetProps) {
  const base = isDarkMode ? PALETTE.dark : PALETTE.light;
  const c = { ...base, primary: accentColor || base.primary };

  if (isCompact) {
    return (
      <FlexWidget
        clickAction="OPEN_CHAT"
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundColor: c.surface,
          borderRadius: 20,
          paddingHorizontal: 14,
          paddingVertical: 10,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <TextWidget text="💬" style={{ fontSize: 16, marginRight: 10 }} />
        <FlexWidget style={{ flex: 1, marginRight: 10 }}>
          <TextWidget
            text={labels.promptPlaceholder}
            maxLines={1}
            truncate="END"
            style={{ fontSize: 13, color: c.textSecondary }}
          />
        </FlexWidget>
        <FlexWidget
          style={{
            backgroundColor: c.primary,
            borderRadius: 16,
            paddingHorizontal: 12,
            paddingVertical: 6,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <TextWidget text="→" style={{ fontSize: 14, color: '#FFFFFF', fontWeight: 'bold' }} />
        </FlexWidget>
      </FlexWidget>
    );
  }

  return (
    <FlexWidget
      clickAction="OPEN_CHAT"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: c.surface,
        borderRadius: 20,
        padding: 14,
        flexDirection: 'column',
      }}
    >
      {/* Header */}
      <FlexWidget
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 8,
        }}
      >
        <TextWidget
          text={labels.title}
          style={{ fontSize: 13, color: c.text, fontWeight: 'bold' }}
        />
        <TextWidget text="💬" style={{ fontSize: 14 }} />
      </FlexWidget>

      {/* Preview area */}
      <FlexWidget
        style={{
          flex: 1,
          flexDirection: 'column',
          justifyContent: 'center',
          marginBottom: 8,
        }}
      >
        {isHidden ? (
          <FlexWidget
            style={{
              backgroundColor: c.bubbleBg,
              borderRadius: 10,
              paddingHorizontal: 10,
              paddingVertical: 8,
            }}
          >
            <TextWidget
              text={`🔒 ${labels.privacyHidden}`}
              maxLines={1}
              truncate="END"
              style={{ fontSize: 12, color: c.textSecondary }}
            />
          </FlexWidget>
        ) : recentReplies.length === 0 ? (
          <TextWidget
            text={labels.emptyHint}
            maxLines={2}
            truncate="END"
            style={{ fontSize: 12, color: c.textLight }}
          />
        ) : (
          recentReplies.slice(0, 2).map((reply, idx) => (
            <FlexWidget
              key={idx}
              style={{
                backgroundColor: c.bubbleBg,
                borderRadius: 10,
                paddingHorizontal: 10,
                paddingVertical: 6,
                marginBottom: idx === 0 && recentReplies.length > 1 ? 6 : 0,
              }}
            >
              <TextWidget
                text={reply}
                maxLines={1}
                truncate="END"
                style={{ fontSize: 12, color: c.text }}
              />
            </FlexWidget>
          ))
        )}
      </FlexWidget>

      {/* Tappable prompt bar */}
      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: c.inputBg,
          borderRadius: 14,
          borderColor: c.border,
          borderWidth: 1,
          paddingLeft: 12,
          paddingRight: 6,
          paddingVertical: 6,
        }}
      >
        <FlexWidget style={{ flex: 1, marginRight: 8 }}>
          <TextWidget
            text={labels.promptPlaceholder}
            maxLines={1}
            truncate="END"
            style={{ fontSize: 12, color: c.textSecondary }}
          />
        </FlexWidget>
        <FlexWidget
          style={{
            backgroundColor: c.primary,
            borderRadius: 12,
            paddingHorizontal: 10,
            paddingVertical: 4,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <TextWidget text="→" style={{ fontSize: 13, color: '#FFFFFF', fontWeight: 'bold' }} />
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}

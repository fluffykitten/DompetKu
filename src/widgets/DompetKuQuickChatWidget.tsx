import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';

interface DompetKuQuickChatWidgetProps {
  label: string;
  isDarkMode?: boolean;
  accentColor?: `#${string}`;
}

export function DompetKuQuickChatWidget({
  label,
  isDarkMode = false,
  accentColor,
}: DompetKuQuickChatWidgetProps) {
  const bg = accentColor || (isDarkMode ? '#8B85FF' : '#6C63FF');

  return (
    <FlexWidget
      clickAction="OPEN_QUICK_CHAT"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: bg,
        borderRadius: 24,
        paddingHorizontal: 14,
        paddingVertical: 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <TextWidget text="💬" style={{ fontSize: 16, marginRight: 8 }} />
      <TextWidget
        text={label}
        maxLines={1}
        truncate="END"
        style={{
          fontSize: 13,
          color: '#FFFFFF',
          fontWeight: 'bold',
        }}
      />
    </FlexWidget>
  );
}

import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, Modal, TouchableOpacity
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { Typography } from '../theme/typography';
import { useTranslation } from 'react-i18next';
import { useCurrency } from '../context/CurrencyContext';
import { hapticLight, hapticMedium } from '../utils/haptics';

interface ParsedNode {
  value: number;
  isPercent: boolean;
}

/**
 * Safe recursive-descent arithmetic evaluator with natural percentage support:
 * - "100000 - 15%" => "85000"
 * - "50000 + 11%"  => "55500"
 * - "200000 * 10%" => "20000"
 * - "50%"          => "0.5"
 */
export function evaluateMathExpression(expr: string): string {
  if (!expr) return '';
  let safeExpr = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/\s+/g, '');
  safeExpr = safeExpr.replace(/[^0-9+\-*/.%]/g, '');
  if (!safeExpr || /[+\-*/.]$/.test(safeExpr)) {
    return '';
  }

  let pos = 0;

  const parseNumber = (): ParsedNode => {
    const start = pos;
    let seenDot = false;
    while (pos < safeExpr.length) {
      const ch = safeExpr[pos];
      if (ch >= '0' && ch <= '9') {
        pos++;
      } else if (ch === '.' && !seenDot) {
        seenDot = true;
        pos++;
      } else {
        break;
      }
    }
    if (pos === start) return { value: NaN, isPercent: false };
    const token = safeExpr.slice(start, pos);
    if (token === '.') return { value: NaN, isPercent: false };
    const value = parseFloat(token);
    let isPercent = false;
    if (safeExpr[pos] === '%') {
      isPercent = true;
      pos++;
    }
    return { value, isPercent };
  };

  const parseUnary = (): ParsedNode => {
    if (safeExpr[pos] === '+') {
      pos++;
      return parseUnary();
    }
    if (safeExpr[pos] === '-') {
      pos++;
      const inner = parseUnary();
      return { value: -inner.value, isPercent: inner.isPercent };
    }
    return parseNumber();
  };

  const parseTerm = (): ParsedNode => {
    let leftNode = parseUnary();
    let leftVal = leftNode.value;
    let leftIsPct = leftNode.isPercent;

    while (pos < safeExpr.length && (safeExpr[pos] === '*' || safeExpr[pos] === '/')) {
      const op = safeExpr[pos++];
      const rightNode = parseUnary();
      const lhs = leftIsPct ? leftVal / 100 : leftVal;
      const rhs = rightNode.isPercent ? rightNode.value / 100 : rightNode.value;
      leftVal = op === '*' ? lhs * rhs : lhs / rhs;
      leftIsPct = false;
    }

    return { value: leftVal, isPercent: leftIsPct };
  };

  const parseExpr = (): number => {
    const first = parseTerm();
    let left = first.isPercent ? first.value / 100 : first.value;

    while (pos < safeExpr.length && (safeExpr[pos] === '+' || safeExpr[pos] === '-')) {
      const op = safeExpr[pos++];
      const rightNode = parseTerm();
      const rhs = rightNode.isPercent
        ? left * (rightNode.value / 100)
        : rightNode.value;
      left = op === '+' ? left + rhs : left - rhs;
    }

    return left;
  };

  const value = parseExpr();
  if (pos !== safeExpr.length) return '';
  if (!Number.isFinite(value) || Number.isNaN(value)) {
    return 'Error';
  }
  return Number(value.toPrecision(12)).toString();
}

interface CalculatorModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (result: number) => void;
  initialValue?: string | number;
}

export default function CalculatorModal({
  visible,
  onClose,
  onSubmit,
  initialValue = '',
}: CalculatorModalProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { currency, formatCurrency } = useCurrency();
  const insets = useSafeAreaInsets();

  const [expression, setExpression] = useState('');
  const [result, setResult] = useState('');

  useEffect(() => {
    if (visible) {
      if (initialValue && Number(initialValue) > 0) {
        const initStr = initialValue.toString();
        setExpression(initStr);
        setResult(initStr);
      } else {
        setExpression('');
        setResult('');
      }
    }
  }, [visible, initialValue]);

  const calculateOnFly = (newExpr: string) => {
    if (!newExpr) {
      setResult('');
      return;
    }
    const evalResult = evaluateMathExpression(newExpr);
    if (evalResult === 'Error') {
      setResult('Error');
    } else if (evalResult) {
      setResult(evalResult);
    }
  };

  const formattedExpression = useMemo(() => {
    if (!expression) return '0';
    return expression
      .replace(/\d+(?:\.\d+)?/g, (num) => {
        const [intPart, decPart] = num.split('.');
        const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, currency.groupSeparator);
        return decPart !== undefined ? `${grouped}${currency.decimalSeparator}${decPart}` : grouped;
      })
      .replace(/\*/g, ' × ')
      .replace(/\//g, ' ÷ ')
      .replace(/\+/g, ' + ')
      .replace(/-/g, ' - ')
      .replace(/\s+/g, ' ')
      .trim();
  }, [expression, currency.groupSeparator, currency.decimalSeparator]);

  const handlePressDigit = (val: string) => {
    hapticLight();
    if (expression.endsWith('%')) return;
    if (val === '.') {
      const lastToken = expression.split(/[+\-×÷]/).pop() || '';
      if (lastToken.includes('.')) return;
      const next = lastToken === '' ? `${expression}0.` : `${expression}.`;
      setExpression(next);
      return;
    }
    const next = expression === '0' ? val : `${expression}${val}`;
    setExpression(next);
    calculateOnFly(next);
  };

  const handlePressOperator = (op: string) => {
    hapticLight();
    if (!expression) return;
    if (op === '%') {
      if (/[+\-×÷.%]$/.test(expression)) return;
      const next = `${expression}%`;
      setExpression(next);
      calculateOnFly(next);
      return;
    }
    const next = /[+\-×÷]$/.test(expression)
      ? `${expression.slice(0, -1)}${op}`
      : `${expression}${op}`;
    setExpression(next);
  };

  const handleClear = () => {
    hapticMedium();
    setExpression('');
    setResult('');
  };

  const handleBackspace = () => {
    hapticLight();
    if (!expression) return;
    const next = expression.slice(0, -1);
    setExpression(next);
    calculateOnFly(next);
  };

  const handleEquals = () => {
    hapticLight();
    if (!expression) return;
    const evalResult = evaluateMathExpression(expression);
    if (evalResult && evalResult !== 'Error') {
      setExpression(evalResult);
      setResult(evalResult);
    } else if (evalResult === 'Error') {
      setResult('Error');
    }
  };

  const handleSave = () => {
    hapticLight();
    const evalResult = evaluateMathExpression(expression) || result;
    const numeric = Number(evalResult);
    if (Number.isFinite(numeric) && numeric >= 0 && evalResult !== 'Error') {
      onSubmit(numeric);
      onClose();
    } else if (!expression) {
      onSubmit(0);
      onClose();
    }
  };

  const previewValue = useMemo(() => {
    if (result === 'Error') return 'Error';
    const num = Number(result);
    if (!result || !Number.isFinite(num)) return '';
    return `= ${formatCurrency(num)}`;
  }, [result, formatCurrency]);

  const keyBgNumber = colors.background;
  const keyBgOp = colors.primary + '18';
  const keyBgDanger = colors.danger + '14';

  const renderKey = (
    label: string,
    onPress: () => void,
    variant: 'number' | 'operator' | 'danger' | 'equals' = 'number',
    opts?: { flex?: number; onLongPress?: () => void; icon?: keyof typeof MaterialCommunityIcons.glyphMap }
  ) => {
    const bg =
      variant === 'operator'
        ? keyBgOp
        : variant === 'danger'
        ? keyBgDanger
        : variant === 'equals'
        ? colors.primary
        : keyBgNumber;
    const fg =
      variant === 'operator'
        ? colors.primary
        : variant === 'danger'
        ? colors.danger
        : variant === 'equals'
        ? '#FFFFFF'
        : colors.text;

    return (
      <TouchableOpacity
        key={label}
        style={[
          styles.key,
          {
            backgroundColor: bg,
            borderColor: variant === 'equals' ? colors.primary : colors.border,
            flex: opts?.flex ?? 1,
          },
        ]}
        onPress={onPress}
        onLongPress={opts?.onLongPress}
        delayLongPress={350}
        activeOpacity={0.72}
      >
        {opts?.icon ? (
          <MaterialCommunityIcons name={opts.icon} size={22} color={fg} />
        ) : (
          <Text
            style={[
              styles.keyText,
              {
                color: fg,
                fontSize: variant === 'operator' || variant === 'equals' ? 22 : 20,
              },
            ]}
          >
            {label}
          </Text>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: colors.modalBackground }]}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 16) + 12,
            },
          ]}
        >
          {/* Sheet handle + header */}
          <View style={styles.handleWrap}>
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
          </View>

          <View style={styles.headerRow}>
            <Text style={[Typography.h4, { color: colors.text }]}>{t('common.calculator', { defaultValue: 'Calculator' })}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <MaterialCommunityIcons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Display */}
          <View
            style={[
              styles.display,
              { backgroundColor: colors.inputBackground, borderColor: colors.border },
            ]}
          >
            <Text
              numberOfLines={1}
              ellipsizeMode="head"
              style={[styles.expressionText, { color: colors.text }]}
            >
              {formattedExpression}
            </Text>
            <Text
              numberOfLines={1}
              style={[
                styles.previewText,
                { color: result === 'Error' ? colors.danger : colors.primary },
              ]}
            >
              {previewValue || ' '}
            </Text>
          </View>

          {/* Keypad */}
          <View style={styles.keypad}>
            <View style={styles.row}>
              {renderKey('C', handleClear, 'danger')}
              {renderKey('%', () => handlePressOperator('%'), 'operator')}
              {renderKey('⌫', handleBackspace, 'danger', {
                icon: 'backspace-outline',
                onLongPress: handleClear,
              })}
              {renderKey('÷', () => handlePressOperator('÷'), 'operator')}
            </View>
            <View style={styles.row}>
              {renderKey('7', () => handlePressDigit('7'))}
              {renderKey('8', () => handlePressDigit('8'))}
              {renderKey('9', () => handlePressDigit('9'))}
              {renderKey('×', () => handlePressOperator('×'), 'operator')}
            </View>
            <View style={styles.row}>
              {renderKey('4', () => handlePressDigit('4'))}
              {renderKey('5', () => handlePressDigit('5'))}
              {renderKey('6', () => handlePressDigit('6'))}
              {renderKey('-', () => handlePressOperator('-'), 'operator')}
            </View>
            <View style={styles.row}>
              {renderKey('1', () => handlePressDigit('1'))}
              {renderKey('2', () => handlePressDigit('2'))}
              {renderKey('3', () => handlePressDigit('3'))}
              {renderKey('+', () => handlePressOperator('+'), 'operator')}
            </View>
            <View style={styles.row}>
              {renderKey('0', () => handlePressDigit('0'), 'number', { flex: 2.06 })}
              {renderKey(currency.decimalSeparator, () => handlePressDigit('.'))}
              {renderKey('=', handleEquals, 'equals')}
            </View>
          </View>

          {/* Save / Confirm button (padded above Android 3-button navbar) */}
          <TouchableOpacity
            style={[styles.saveBtn, { backgroundColor: colors.primary }]}
            onPress={handleSave}
            activeOpacity={0.85}
          >
            <MaterialCommunityIcons name="check" size={20} color="#FFFFFF" />
            <Text style={styles.saveBtnText}>{t('common.save')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  handleWrap: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  display: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 12,
    alignItems: 'flex-end',
  },
  expressionText: {
    fontSize: 28,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  previewText: {
    fontSize: 15,
    fontWeight: '600',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
    minHeight: 20,
  },
  keypad: {
    gap: 8,
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  key: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  saveBtn: {
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});

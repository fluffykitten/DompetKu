import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, Modal, TouchableOpacity,
  Platform
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { Typography } from '../theme/typography';
import { useTranslation } from 'react-i18next';
import { useCurrency } from '../context/CurrencyContext';
import { hapticLight } from '../utils/haptics';

// Safe recursive-descent arithmetic evaluator (+, -, *, /, decimals, unary minus)
export function evaluateMathExpression(expr: string): string {
  if (!expr) return '';
  let safeExpr = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/\s+/g, '');
  safeExpr = safeExpr.replace(/[^0-9+\-*/.]/g, '');
  if (!safeExpr || /[+\-*/.]$/.test(safeExpr)) {
    return '';
  }

  let pos = 0;

  const parseNumber = (): number => {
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
    if (pos === start) return NaN;
    const token = safeExpr.slice(start, pos);
    return token === '.' ? NaN : parseFloat(token);
  };

  const parseUnary = (): number => {
    if (safeExpr[pos] === '+') {
      pos++;
      return parseUnary();
    }
    if (safeExpr[pos] === '-') {
      pos++;
      return -parseUnary();
    }
    return parseNumber();
  };

  const parseTerm = (): number => {
    let left = parseUnary();
    while (pos < safeExpr.length && (safeExpr[pos] === '*' || safeExpr[pos] === '/')) {
      const op = safeExpr[pos++];
      const right = parseUnary();
      if (op === '*') left *= right;
      else left /= right;
    }
    return left;
  };

  const parseExpr = (): number => {
    let left = parseTerm();
    while (pos < safeExpr.length && (safeExpr[pos] === '+' || safeExpr[pos] === '-')) {
      const op = safeExpr[pos++];
      const right = parseTerm();
      if (op === '+') left += right;
      else left -= right;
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
  initialValue = '' 
}: CalculatorModalProps) {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const { currency } = useCurrency();
  
  const [expression, setExpression] = useState('');
  const [result, setResult] = useState('');

  // Reset or set initial value when modal opens
  useEffect(() => {
    if (visible) {
      if (initialValue && Number(initialValue) > 0) {
        setExpression(initialValue.toString());
        setResult(initialValue.toString());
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
    const candidate = newExpr.replace(/[+\-×÷.]+$/, '');
    if (!candidate) {
      setResult('');
      return;
    }
    const res = evaluateMathExpression(candidate);
    if (res === 'Error') {
      setResult('Error');
    } else if (res !== '') {
      setResult(res);
    } else {
      setResult('');
    }
  };

  const handlePress = (value: string) => {
    hapticLight();
    if (expression === 'Error') {
      setExpression(value);
      calculateOnFly(value);
      return;
    }

    // Handle percentage
    if (value === '%') {
      if (result && result !== 'Error') {
        const val = parseFloat(result) / 100;
        setExpression(val.toString());
        setResult(val.toString());
      }
      return;
    }

    const lastChar = expression.slice(-1);
    const operators = ['+', '-', '×', '÷'];
    
    // Prevent multiple consecutive operators
    if (operators.includes(value) && operators.includes(lastChar)) {
      const newExpr = expression.slice(0, -1) + value;
      setExpression(newExpr);
      return;
    }
    
    // Prevent multiple decimals in the current number token
    if (value === '.') {
      const currentToken = expression.split(/[+\-×÷]/).pop() || '';
      if (currentToken.includes('.')) {
        return;
      }
    }

    // Prevent operator at start (except minus)
    if (expression.length === 0 && operators.includes(value) && value !== '-') {
      return;
    }

    const newExpr = expression + value;
    setExpression(newExpr);
    calculateOnFly(newExpr);
  };

  const handleDelete = () => {
    hapticLight();
    if (expression === 'Error') {
      setExpression('');
      setResult('');
      return;
    }
    const newExpr = expression.slice(0, -1);
    setExpression(newExpr);
    calculateOnFly(newExpr);
  };

  const handleClear = () => {
    hapticLight();
    setExpression('');
    setResult('');
  };

  const handleSubmit = () => {
    const raw = (result && result !== 'Error') ? result : expression;
    const evaluated = evaluateMathExpression(raw) || raw;
    const numeric = Number(evaluated);
    const finalNumber = !Number.isFinite(numeric) || Number.isNaN(numeric)
      ? 0
      : Math.max(0, numeric);

    onSubmit(finalNumber);
    onClose();
  };

  const handleEqual = () => {
    hapticLight();
    const res = evaluateMathExpression(expression);
    if (res && res !== 'Error') {
      setExpression(res);
      setResult(res);
    }
  };

  const formatResultDisplay = (val: string) => {
    if (!val || val === 'Error') return val;
    const num = parseFloat(val);
    if (!Number.isFinite(num) || Number.isNaN(num)) return val;
    const locale = currency?.groupSeparator === ',' ? 'en-US' : (i18n.language === 'en' ? 'en-US' : 'id-ID');
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }).format(num);
  };

  const renderButton = (label: string, type: 'number' | 'operator' | 'action' = 'number') => {
    const isOperator = type === 'operator';
    
    let bgColor = colors.inputBackground;
    let textColor = colors.text;

    if (isOperator) {
      bgColor = colors.primary + '15';
      textColor = colors.primary;
    } else if (label === 'C' || label === '⌫') {
      bgColor = colors.danger + '15';
      textColor = colors.danger;
    } else if (label === '=') {
      bgColor = colors.primary;
      textColor = '#fff';
    }

    return (
      <TouchableOpacity
        key={label}
        style={[styles.btn, { backgroundColor: bgColor }]}
        onPress={() => {
          if (label === 'C') handleClear();
          else if (label === '⌫') handleDelete();
          else if (label === '=') handleEqual();
          else handlePress(label);
        }}
        activeOpacity={0.7}
      >
        {label === '⌫' ? (
          <MaterialCommunityIcons name="backspace-outline" size={24} color={textColor} />
        ) : (
          <Text style={[styles.btnText, { color: textColor, fontWeight: isOperator || label === '=' ? 'bold' : 'normal' }]}>
            {label}
          </Text>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        
        <View style={[styles.container, { backgroundColor: colors.surface, paddingBottom: Platform.OS === 'ios' ? 40 : 20 }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.borderLight }]}>
            <Text style={[Typography.h4, { color: colors.text }]}>{t('common.calculator')}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <MaterialCommunityIcons name="close" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Display Base */}
          <View style={[styles.display, { backgroundColor: colors.background }]}>
            <Text 
              style={[styles.expressionText, { color: colors.textSecondary }]} 
              numberOfLines={2} 
              adjustsFontSizeToFit
            >
              {expression || '0'}
            </Text>
            <Text 
              style={[styles.resultText, { color: colors.text }]} 
              numberOfLines={1} 
              adjustsFontSizeToFit
            >
              = {formatResultDisplay(result) || '0'}
            </Text>
          </View>

          {/* Keypad Base */}
          <View style={styles.keypad}>
            <View style={styles.row}>
              {renderButton('C', 'action')}
              {renderButton('⌫', 'action')}
              {renderButton('%', 'operator')}
              {renderButton('÷', 'operator')}
            </View>
            <View style={styles.row}>
              {renderButton('7')}
              {renderButton('8')}
              {renderButton('9')}
              {renderButton('×', 'operator')}
            </View>
            <View style={styles.row}>
              {renderButton('4')}
              {renderButton('5')}
              {renderButton('6')}
              {renderButton('-', 'operator')}
            </View>
            <View style={styles.row}>
              {renderButton('1')}
              {renderButton('2')}
              {renderButton('3')}
              {renderButton('+', 'operator')}
            </View>
            <View style={styles.row}>
              {renderButton('000')}
              {renderButton('0')}
              {renderButton('.')}
              {renderButton('=', 'action')}
            </View>
          </View>
          
          {/* Submit Button */}
          <TouchableOpacity 
            style={[styles.submitBtn, { backgroundColor: colors.primary }]}
            onPress={handleSubmit}
            activeOpacity={0.8}
          >
            <Text style={[Typography.button, { color: '#fff' }]}>
              {t('common.save')}
            </Text>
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
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  backdrop: {
    flex: 1,
  },
  container: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: 16,
  },
  closeBtn: {
    padding: 4,
  },
  display: {
    borderRadius: 16,
    padding: 20,
    alignItems: 'flex-end',
    marginBottom: 20,
  },
  expressionText: {
    fontSize: 24,
    marginBottom: 8,
    minHeight: 32,
  },
  resultText: {
    fontSize: 36,
    fontWeight: '700',
  },
  keypad: {
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  btn: {
    flex: 1,
    aspectRatio: 1.25,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    fontSize: 24,
  },
  submitBtn: {
    marginTop: 20,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

import i18n from '../i18n';

export const formatDate = (dateString: string): string => {
  const date = new Date(dateString);
  const today = new Date();

  if (
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear()
  ) {
    return i18n.t('common.today');
  }

  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear()
  ) {
    return i18n.t('common.yesterday');
  }

  const locale = i18n.language === 'id' ? 'id-ID' : 'en-US';
  return date.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export const formatMonth = (month: number, year: number): string => {
  const locale = i18n.language === 'id' ? 'id-ID' : 'en-US';
  const date = new Date(year, month - 1, 1);
  return date.toLocaleDateString(locale, {
    month: 'long',
    year: 'numeric',
  });
};

// Local YYYY-MM-DDTHH:mm:ss string so LIKE 'YYYY-MM-%' queries match local calendar months
export const toLocalISOString = (date: Date): string => {
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

export const toISODate = (date: Date): string => {
  return toLocalISOString(date).split('T')[0];
};

export const getFirstDayOfMonth = (year: number, month: number): Date => {
  return new Date(year, month - 1, 1);
};

export const getLastDayOfMonth = (year: number, month: number): Date => {
  return new Date(year, month, 0); // 0 gets the last day of previous month
};

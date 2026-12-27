import en from '../i18n/locales/en.json';
import id from '../i18n/locales/id.json';

type JsonObj = Record<string, unknown>;

function flatten(obj: JsonObj, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(out, flatten(v as JsonObj, key));
    } else {
      out[key] = typeof v === 'string' ? v : String(v);
    }
  }
  return out;
}

function getPlaceholders(str: string): string[] {
  const matches = str.match(/\{\{[^}]+\}\}/g) || [];
  return [...new Set(matches)].sort();
}

describe('i18n locale parity (en.json vs id.json)', () => {
  const enFlat = flatten(en as JsonObj);
  const idFlat = flatten(id as JsonObj);
  const enKeys = Object.keys(enFlat).sort();
  const idKeys = Object.keys(idFlat).sort();

  test('has identical key sets in both locales', () => {
    const missingInId = enKeys.filter((k) => !(k in idFlat));
    const missingInEn = idKeys.filter((k) => !(k in enFlat));
    expect({ missingInId, missingInEn }).toEqual({ missingInId: [], missingInEn: [] });
  });

  test('has no empty translation values', () => {
    const emptyEn = enKeys.filter((k) => !enFlat[k].trim());
    const emptyId = idKeys.filter((k) => !idFlat[k].trim());
    expect({ emptyEn, emptyId }).toEqual({ emptyEn: [], emptyId: [] });
  });

  test('has matching {{placeholder}} variables for every key', () => {
    const mismatches: Array<{ key: string; en: string[]; id: string[] }> = [];
    for (const k of enKeys) {
      if (!(k in idFlat)) continue;
      const enPh = getPlaceholders(enFlat[k]);
      const idPh = getPlaceholders(idFlat[k]);
      if (JSON.stringify(enPh) !== JSON.stringify(idPh)) {
        mismatches.push({ key: k, en: enPh, id: idPh });
      }
    }
    expect(mismatches).toEqual([]);
  });
});

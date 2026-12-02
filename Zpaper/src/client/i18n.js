import en from '../../locale/en.json';
import zh from '../../locale/zh.json';
import { NS } from './namespace.js';

export { NS };

function uiDictionary(source) {
  const result = {};
  for (const [key, value] of Object.entries(source)) {
    if (key === 'meta') continue;
    if (typeof value === 'string') result[key] = value;
  }
  return result;
}

export const dictionaries = {
  zh: uiDictionary(zh),
  en: uiDictionary(en),
};

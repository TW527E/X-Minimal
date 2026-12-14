import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const i18nSource = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');

function loadI18n(htmlLang = '', navLang = 'en-US', pref = 'auto') {
  const scope = {
    document: { documentElement: { getAttribute: attr => (attr === 'lang' ? htmlLang : null) } },
    navigator: { language: navLang },
    settings: { language: pref },
  };
  runInNewContext(`(function() {\n${i18nSource}\nthis.__out = { SUPPORTED_LANGS, I18N, I18N_NAV, mapLangTag, detectXLanguage, activeLang, t, navLabel };\n}).call(this);`, scope);
  return scope.__out;
}

test('all 5 languages (en, ja, ko, zh-Hant, zh-Hans) have complete key parity', () => {
  const { SUPPORTED_LANGS, I18N, I18N_NAV } = loadI18n('en');
  assert.deepEqual([...SUPPORTED_LANGS], ['en', 'ja', 'ko', 'zh-Hant', 'zh-Hans']);
  const enKeys = Object.keys(I18N.en).sort();
  const enNavKeys = Object.keys(I18N_NAV.en).sort();

  for (const lang of SUPPORTED_LANGS) {
    assert.deepEqual(Object.keys(I18N[lang]).sort(), enKeys, `I18N key mismatch in ${lang}`);
    assert.deepEqual(Object.keys(I18N_NAV[lang]).sort(), enNavKeys, `I18N_NAV key mismatch in ${lang}`);
    for (const k of enKeys) {
      assert.equal(typeof I18N[lang][k], 'string', `${lang}.${k} must be a string`);
      assert.ok(I18N[lang][k].length > 0, `${lang}.${k} must be non-empty`);
    }
  }
});

test('auto language follows X <html lang> and falls back to English for unsupported languages', () => {
  assert.equal(loadI18n('en').activeLang(), 'en');
  assert.equal(loadI18n('en-GB').activeLang(), 'en');
  assert.equal(loadI18n('ja').activeLang(), 'ja');
  assert.equal(loadI18n('ja-JP').activeLang(), 'ja');
  assert.equal(loadI18n('ko').activeLang(), 'ko');
  assert.equal(loadI18n('zh-Hant').activeLang(), 'zh-Hant');
  assert.equal(loadI18n('zh-TW').activeLang(), 'zh-Hant');
  assert.equal(loadI18n('zh-HK').activeLang(), 'zh-Hant');
  assert.equal(loadI18n('zh-Hans').activeLang(), 'zh-Hans');
  assert.equal(loadI18n('zh-CN').activeLang(), 'zh-Hans');
  assert.equal(loadI18n('zh').activeLang(), 'zh-Hans');

  // Unsupported X languages MUST default to English (not navigator.language)
  assert.equal(loadI18n('fr', 'zh-TW').activeLang(), 'en');
  assert.equal(loadI18n('de', 'ja-JP').activeLang(), 'en');
  assert.equal(loadI18n('es', 'ko-KR').activeLang(), 'en');

  // Explicit user override wins over <html lang>
  assert.equal(loadI18n('en', 'en-US', 'ja').activeLang(), 'ja');
  assert.equal(loadI18n('ja', 'ja-JP', 'ko').activeLang(), 'ko');
  assert.equal(loadI18n('fr', 'fr-FR', 'zh-Hant').activeLang(), 'zh-Hant');
});

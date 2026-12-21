import assert from 'node:assert/strict';
import test from 'node:test';
import core from '../connected/businessCoreTranslations';

test('every Business core localization preserves all message placeholders in all four locales',()=>{
  const placeholders=(v:string)=>Array.from(new Set(v.match(/\{[a-zA-Z][a-zA-Z0-9_]*\}/g)??[])).sort();
  for(const [english,translations] of Object.entries(core)){
    assert.equal(translations.length,4,english);
    for(const value of translations){
      assert.ok(value.trim(),english);
      assert.deepEqual(placeholders(value),placeholders(english),english+': '+value);
    }
  }
});

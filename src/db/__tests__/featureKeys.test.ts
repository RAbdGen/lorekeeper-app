import { featureKey, parseFeatureKeys, remapFeatureKeys } from '../featureKeys';

it('reads a list of keys, and nothing else', () => {
  const keys = [featureKey('class:monk', 'monks-focus'), featureKey('srd:2024:elf/drow', 'trance'), featureKey('custom:12', 'f3')];
  expect(parseFeatureKeys(JSON.stringify(keys))).toEqual(keys);
  for (const bad of ['', '{}', '["monk"]', '[1]', '["custom:0#f1"]']) expect(parseFeatureKeys(bad)).toBeNull();
});

it('renames the options of the keys, and drops the unknown ones', () => {
  const json = JSON.stringify(['class:monk#evasion', 'custom:3#f1', 'custom:4#f1']);
  expect(JSON.parse(remapFeatureKeys(json, (id) => (id === 3 ? 12 : undefined)))).toEqual(['class:monk#evasion', 'custom:12#f1']);
});

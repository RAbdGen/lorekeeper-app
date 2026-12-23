import { featureKey, parseFeatureKeys, remapFeatureKeys } from '../featureKeys';

it('reads a list of keys, and nothing else', () => {
  const keys = [featureKey('class:monk', 'monks-focus'), featureKey('srd:2024:elf/drow', 'trance'), featureKey('custom:12', 'f3'), featureKey('class:custom-3', 'f1')];
  expect(parseFeatureKeys(JSON.stringify(keys))).toEqual(keys);
  for (const bad of ['', '{}', '["monk"]', '[1]', '["custom:0#f1"]', '["class:custom-0#f1"]', '["class:custom-x#f1"]']) expect(parseFeatureKeys(bad)).toBeNull();
});

it('renames the options and classes of the keys, and drops the unknown ones', () => {
  const json = JSON.stringify(['class:monk#evasion', 'custom:3#f1', 'custom:4#f1', 'class:custom-3#f2', 'class:custom-5#f2']);
  expect(JSON.parse(remapFeatureKeys(json, (id) => (id === 3 ? 12 : undefined), (id) => (id === 'custom-3' ? 'custom-8' : undefined)))).toEqual(['class:monk#evasion', 'custom:12#f1', 'class:custom-8#f2']);
});

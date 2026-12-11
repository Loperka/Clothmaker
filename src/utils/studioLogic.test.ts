import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCustomTag,
  buildCltmLibArchive,
  buildRandomOutfit,
  computeOpaqueBounds,
  deleteLayerFromStack,
  duplicateLayerInStack,
  equipItemOnLayers,
  extractOutfitPalette,
  isProtectedTag,
  moveLayerOrder,
  normalizeHex,
  parseCltmLibArchive,
  parseProject,
  pushHistory,
  redoHistory,
  removeCustomTag,
  removeTagFromStudio,
  removeWardrobeItem,
  reorderLayerByIds,
  resolveItemForGender,
  serializeProject,
  switchLayersMannequinGender,
  toggleWardrobeItemTag,
  undoHistory,
} from './studioLogic';
import { CltmPack, HistoryState, StudioLayer, WardrobeItem } from '../types';

const tinySvgMale = `data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="#fff"/></svg>'
).toString('base64')}`;

const tinySvgFemale = `data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="10"><circle cx="4" cy="5" r="4" fill="#fff"/></svg>'
).toString('base64')}`;

const mockBaseMale: StudioLayer = {
  id: 'layer_base',
  itemId: 'base_male_v1',
  name: 'Манекен (Мужчина)',
  slot: 'base',
  x: 500,
  y: 210,
  width: 1000,
  height: 2500,
  scale: 100,
  rotation: 0,
  opacity: 100,
  flipX: false,
  flipY: false,
  color: '#EEF1F6',
  visible: true,
  locked: true,
  isBase: true,
  appliedGender: 'male',
  lineSrc: tinySvgMale,
  fillSrc: tinySvgMale,
};

const mockBaseFemale: StudioLayer = {
  ...mockBaseMale,
  itemId: 'base_female_v1',
  name: 'Манекен (Женщина)',
  appliedGender: 'female',
  lineSrc: tinySvgFemale,
  fillSrc: tinySvgFemale,
};

const mockJacket: WardrobeItem = {
  id: 'denim_jacket',
  name: 'Оверсайз джинсовка',
  slot: 'torso',
  tags: ['Мужчина', 'Женщина', 'Стритвир', 'Оверсайз'],
  packId: 'starter_pack',
  width: 840,
  height: 920,
  defaultX: 580,
  defaultY: 640,
  defaultColor: '#5B7C99',
  lineSrc: tinySvgMale,
  fillSrc: tinySvgMale,
  genderVariants: {
    male: {
      width: 840,
      height: 920,
      defaultX: 580,
      defaultY: 640,
      lineSrc: tinySvgMale,
      fillSrc: tinySvgMale,
    },
    female: {
      width: 780,
      height: 860,
      defaultX: 610,
      defaultY: 650,
      lineSrc: tinySvgFemale,
      fillSrc: tinySvgFemale,
    },
  },
  references: [
    {
      id: 'ref_1',
      title: 'Оверсайз джинсовка',
      caption: 'Складки денима',
      material: 'Деним 14oz',
      imageSrc: tinySvgMale,
      itemId: 'denim_jacket',
    },
  ],
};

const mockHoodie: WardrobeItem = {
  id: 'urban_hoodie',
  name: 'Худи с капюшоном',
  slot: 'torso',
  tags: ['Мужчина', 'Женщина', 'Стритвир', 'Оверсайз'],
  packId: 'starter_pack',
  width: 780,
  height: 880,
  defaultX: 610,
  defaultY: 610,
  defaultColor: '#C98A4B',
  lineSrc: tinySvgMale,
  fillSrc: tinySvgMale,
  references: [],
};

const mockPants: WardrobeItem = {
  id: 'cargo_pants',
  name: 'Карго брюки',
  slot: 'legs',
  tags: ['Мужчина', 'Женщина', 'Стритвир'],
  packId: 'starter_pack',
  width: 680,
  height: 1180,
  defaultX: 660,
  defaultY: 1360,
  defaultColor: '#666E4C',
  lineSrc: tinySvgMale,
  fillSrc: tinySvgMale,
  references: [],
};

test('computeOpaqueBounds crops transparent borders accurately', () => {
  const width = 10;
  const height = 8;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const setPixel = (x: number, y: number, a: number) => {
    const idx = (y * width + x) * 4;
    rgba[idx] = 255;
    rgba[idx + 1] = 255;
    rgba[idx + 2] = 255;
    rgba[idx + 3] = a;
  };
  setPixel(2, 1, 255);
  setPixel(6, 5, 200);
  setPixel(0, 0, 3);

  const bounds = computeOpaqueBounds(rgba, width, height, 8);
  assert.deepEqual(bounds, { x: 2, y: 1, width: 5, height: 5, empty: false });
});

test('computeOpaqueBounds returns empty for fully transparent buffer', () => {
  const rgba = new Uint8ClampedArray(4 * 4 * 4);
  const bounds = computeOpaqueBounds(rgba, 4, 4);
  assert.equal(bounds.empty, true);
  assert.equal(bounds.width, 0);
});

test('equipItemOnLayers handles replace vs stack mode and keeps base layer last', () => {
  const step1 = equipItemOnLayers([mockBaseMale], mockHoodie, 'stack', '1', 'male');
  assert.equal(step1.layers.length, 2);
  assert.equal(step1.layers[1].isBase, true);

  const step2 = equipItemOnLayers(step1.layers, mockJacket, 'stack', '2', 'male');
  assert.equal(step2.layers.length, 3);
  assert.equal(step2.layers[2].isBase, true);

  const step3 = equipItemOnLayers(step2.layers, mockPants, 'stack', '3', 'male');
  assert.equal(step3.layers.length, 4);
  const step4 = equipItemOnLayers(step3.layers, mockHoodie, 'replace', '4', 'male');
  assert.equal(step4.layers.length, 4);
  assert.equal(step4.layers[step4.layers.length - 1].isBase, true);
});

test('moveLayerOrder, reorderLayerByIds, duplicate, and delete protect base mannequin', () => {
  const step1 = equipItemOnLayers([mockBaseMale], mockPants, 'stack', 'p');
  const step2 = equipItemOnLayers(step1.layers, mockJacket, 'stack', 'j');
  assert.equal(step2.layers[0].itemId, 'denim_jacket');
  assert.equal(step2.layers[1].itemId, 'cargo_pants');

  const movedDown = moveLayerOrder(step2.layers, step2.layers[0].id, 'down');
  assert.equal(movedDown[0].itemId, 'cargo_pants');
  assert.equal(movedDown[1].itemId, 'denim_jacket');
  assert.equal(movedDown[2].isBase, true);

  const blocked = moveLayerOrder(movedDown, movedDown[1].id, 'down');
  assert.equal(blocked[2].isBase, true);
  assert.equal(blocked[1].itemId, 'denim_jacket');

  const reordered = reorderLayerByIds(movedDown, movedDown[1].id, movedDown[0].id);
  assert.equal(reordered[0].itemId, 'denim_jacket');

  const dup = duplicateLayerInStack(reordered, reordered[0].id, 'dup');
  assert.equal(dup.layers.length, 4);
  assert.ok(dup.layers[0].name.includes('(копия)'));

  const delBase = deleteLayerFromStack(dup.layers, mockBaseMale.id);
  assert.equal(delBase.layers.length, 4);

  const delCopy = deleteLayerFromStack(dup.layers, dup.layers[0].id);
  assert.equal(delCopy.layers.length, 3);
});

test('undoHistory and redoHistory maintain clean snapshots', () => {
  let hist: HistoryState = { past: [], present: [mockBaseMale], future: [] };
  const s1 = equipItemOnLayers(hist.present, mockJacket, 'stack', '1').layers;
  hist = pushHistory(hist, s1);
  assert.equal(hist.present.length, 2);
  assert.equal(hist.past.length, 1);

  hist = undoHistory(hist);
  assert.equal(hist.present.length, 1);
  assert.equal(hist.future.length, 1);

  hist = redoHistory(hist);
  assert.equal(hist.present.length, 2);
  assert.equal(hist.future.length, 0);
});

test('normalizeHex and extractOutfitPalette work deterministically', () => {
  assert.equal(normalizeHex('abc'), '#AABBCC');
  assert.equal(normalizeHex('#5b7c99'), '#5B7C99');
  assert.equal(normalizeHex('invalid', '#112233'), '#112233');

  const s1 = equipItemOnLayers([mockBaseMale], mockJacket, 'stack', '1').layers;
  const s2 = equipItemOnLayers(s1, mockHoodie, 'stack', '2').layers;
  const palette = extractOutfitPalette(s2);
  assert.equal(palette[0], '#C98A4B');
  assert.equal(palette[1], '#5B7C99');
  assert.equal(palette.length, 7);
});

test('buildCltmLibArchive and parseCltmLibArchive round-trip dual genderVariants cleanly', async () => {
  const archiveBytes = await buildCltmLibArchive({
    packId: 'test_pack_01',
    name: 'Streetwear Custom Pack',
    author: 'Studio Tester',
    items: [mockJacket],
  });

  const { pack, items } = await parseCltmLibArchive(archiveBytes);
  assert.equal(pack.id, 'test_pack_01');
  assert.equal(items.length, 1);
  assert.equal(items[0].name, 'Оверсайз джинсовка');
  assert.equal(items[0].genderVariants?.male?.width, 840);
  assert.equal(items[0].genderVariants?.female?.width, 780);
  assert.equal(items[0].genderVariants?.female?.defaultX, 610);
  assert.equal(items[0].references.length, 1);
});

test('serializeProject and parseProject round-trip .CltMProj format with mannequinGender', () => {
  const raw = serializeProject({
    format: 'CltMProj',
    version: '1.0.4',
    projectName: 'Untitled_Outfit_01.cltm',
    mannequinName: 'Base_Female_v1',
    mannequinGender: 'female',
    savedAt: '2026-12-11T00:00:00.000Z',
    layers: [mockBaseFemale],
    selectedLayerId: null,
    viewSettings: {
      silhouetteMode: false,
      flipView: false,
      showGrid: false,
      bgMode: 'checkered',
    },
  });
  const parsed = parseProject(raw);
  assert.equal(parsed.projectName, 'Untitled_Outfit_01.cltm');
  assert.equal(parsed.mannequinGender, 'female');
  assert.equal(parsed.layers.length, 1);
});

test('buildRandomOutfit preserves base mannequin at bottom', () => {
  const res = buildRandomOutfit([mockJacket, mockHoodie, mockPants], mockBaseMale, () => 0.42, 'male');
  assert.ok(res.layers.length >= 2);
  assert.equal(res.layers[res.layers.length - 1].isBase, true);
});

test('gender variant resolution and live mannequin switching preserve color without wardrobe duplication', () => {
  // Single Wardrobe item resolves to female variant when female model is active
  const resolvedF = resolveItemForGender(mockJacket, 'female');
  assert.equal(resolvedF.width, 780);
  assert.equal(resolvedF.fillSrc, tinySvgFemale);

  // Equip on male, customize color, then switch mannequin to female
  const equippedMale = equipItemOnLayers([mockBaseMale], mockJacket, 'stack', 'g1', 'male');
  const recolored = equippedMale.layers.map((l) =>
    l.isBase ? l : { ...l, color: '#AA2233' }
  );
  const switched = switchLayersMannequinGender(
    recolored,
    [mockJacket],
    'female',
    mockBaseFemale
  );

  const jacketLayer = switched.find((l) => l.itemId === mockJacket.id)!;
  const baseLayer = switched.find((l) => l.isBase)!;
  assert.equal(jacketLayer.width, 780);
  assert.equal(jacketLayer.fillSrc, tinySvgFemale);
  assert.equal(jacketLayer.color, '#AA2233');
  assert.equal(jacketLayer.appliedGender, 'female');
  assert.equal(baseLayer.itemId, 'base_female_v1');
});

test('tag deletion allows deleting any tag EXCEPT Все, Мужчина, Женщина', () => {
  assert.equal(isProtectedTag('Все'), true);
  assert.equal(isProtectedTag('Мужчина'), true);
  assert.equal(isProtectedTag('Женщина'), true);
  assert.equal(isProtectedTag('Стритвир'), false);

  const startTags = ['Все', 'Мужчина', 'Женщина', 'Стритвир', 'Оверсайз'];

  // Attempting to delete protected tags must be blocked
  for (const protectedTag of ['Все', 'Мужчина', 'Женщина']) {
    const blocked = removeTagFromStudio(startTags, [mockJacket], protectedTag);
    assert.equal(blocked.removed, false);
    assert.equal(blocked.availableTags.length, 5);
  }

  // Deleting a starter style tag ("Стритвир") succeeds and strips it from items
  const delStyle = removeTagFromStudio(startTags, [mockJacket], 'Стритвир');
  assert.equal(delStyle.removed, true);
  assert.ok(!delStyle.availableTags.includes('Стритвир'));
  assert.ok(!delStyle.wardrobe[0].tags.includes('Стритвир'));

  // Adding and removing a custom tag works cleanly
  const r1 = addCustomTag(delStyle.availableTags, '  Киберпанк  ');
  assert.equal(r1.added, 'Киберпанк');
  const toggled = toggleWardrobeItemTag(delStyle.wardrobe, mockJacket.id, 'Киберпанк');
  assert.ok(toggled[0].tags.includes('Киберпанк'));
  const removed = removeCustomTag(r1.tags, toggled, 'Киберпанк');
  assert.ok(!removed.customTags.includes('Киберпанк'));
  assert.ok(!removed.wardrobe[0].tags.includes('Киберпанк'));
});

test('removeWardrobeItem removes item and updates pack itemCount', () => {
  const packs: CltmPack[] = [
    { id: 'starter_pack', name: 'Starter', author: 'Team', version: '1.0', itemCount: 2 },
  ];
  const res = removeWardrobeItem([mockJacket, mockHoodie], packs, mockHoodie.id);
  assert.equal(res.removedItem?.id, mockHoodie.id);
  assert.equal(res.wardrobe.length, 1);
  assert.equal(res.packs[0].itemCount, 1);
});

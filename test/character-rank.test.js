import test from 'node:test';
import assert from 'node:assert/strict';
import { rankCharactersByProminence, findHeroCharacter } from '../src/editor/ai.js';

test('rankCharactersByProminence: correctly ranks center/large person as hero over background props', () => {
  const canvasW = 1000, canvasH = 1000;

  const objects = [
    // Prop: massive car parked in the corner (x: 0, y: 0, w: 400, h: 400)
    {
      id: 1,
      label: 'car',
      score: 95,
      box: [0, 0, 400, 400],
      w: 400,
      h: 400
    },
    // Background character: small person in the corner
    {
      id: 2,
      label: 'person',
      score: 80,
      box: [800, 800, 900, 950],
      w: 100,
      h: 150
    },
    // Main Hero: prominent character right in the center (x: 350, y: 200, w: 300, h: 600)
    {
      id: 3,
      label: 'person',
      score: 90,
      box: [350, 200, 650, 800],
      w: 300,
      h: 600
    }
  ];

  const ranked = rankCharactersByProminence(objects, canvasW, canvasH);

  assert.equal(ranked.length, 3);
  // Hero must be object 3 (central prominent person)
  assert.equal(ranked[0].id, 3, 'Central prominent person must be ranked #1 Hero');
  assert.equal(ranked[0].isHero, true);
  assert.equal(ranked[0].rank, 1);

  // Object 2 (small person) must still rank ahead of the car due to person bonus
  assert.equal(ranked[1].id, 2, 'Person must rank ahead of car');
  assert.equal(ranked[1].isHero, false);
  assert.equal(ranked[1].rank, 2);

  // Car ranked last
  assert.equal(ranked[2].id, 1);
  assert.equal(ranked[2].isHero, false);
});

test('findHeroCharacter: returns the single top hero candidate', () => {
  const canvasW = 1000, canvasH = 1000;
  const objects = [
    { id: 1, label: 'bottle', score: 99, box: [100, 100, 200, 300], w: 100, h: 200 },
    { id: 2, label: 'person', score: 85, box: [300, 100, 700, 900], w: 400, h: 800 }
  ];

  const hero = findHeroCharacter(objects, canvasW, canvasH);
  assert.ok(hero);
  assert.equal(hero.id, 2);
  assert.equal(hero.isHero, true);

  // Empty input returns null
  assert.equal(findHeroCharacter([], 1000, 1000), null);
  assert.equal(findHeroCharacter(null, 1000, 1000), null);
});

test('rankCharactersByProminence: gracefully handles images with no person detected', () => {
  const canvasW = 800, canvasH = 600;
  const objects = [
    // Prop in top corner
    { id: 1, label: 'laptop', score: 70, box: [10, 10, 100, 100], w: 90, h: 90 },
    // Center object
    { id: 2, label: 'tv', score: 85, box: [200, 150, 600, 450], w: 400, h: 300 }
  ];

  const ranked = rankCharactersByProminence(objects, canvasW, canvasH);
  assert.equal(ranked.length, 2);
  // Center TV should rank higher than corner laptop
  assert.equal(ranked[0].id, 2);
  assert.equal(ranked[0].isHero, true);
});

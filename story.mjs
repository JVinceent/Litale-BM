// Rules for the structured story output (scene prompts v5 and v6), shared by scenes.mjs and build-scenes.mjs.

export const LIFE_STAGES = ['infant', 'child', 'teen', 'adult', 'middle_aged', 'elderly'];
export const UNKNOWN_STAGE = 'unknown'; // the story does not say the age at that moment

// PASS/FAIL checks for the character list and each scene's use of it.
// Character ids are local to one story; they are not database ids.
export function characterChecks(output) {
  const people = Array.isArray(output?.characters) ? output.characters : [];
  const scenes = Array.isArray(output?.scenes) ? output.scenes : [];
  const known = new Set(people.map(p => p.id));
  const every = test => scenes.length > 0 && scenes.every(s => Array.isArray(s.characters) && test(s.characters));
  const check = (name, pass) => ({ name, pass });
  return [
    check('character ids are char_NNN and unique',
      people.length > 0 && known.size === people.length && people.every(p => /^char_\d{3}$/.test(p.id))),
    check('scene characters are listed once each',
      every(cast => new Set(cast.map(c => c.character_id)).size === cast.length && cast.every(c => known.has(c.character_id)))),
    check('actions mention only people in the scene',
      every(cast => cast.every(c => (String(c.action).match(/char_\d+/g) ?? []).every(id => cast.some(o => o.character_id === id))))),
    check('life stages are valid',
      every(cast => cast.every(c => c.life_stage === UNKNOWN_STAGE || LIFE_STAGES.includes(c.life_stage)))),
  ];
}

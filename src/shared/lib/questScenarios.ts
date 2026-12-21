/**
 * Map quest IDs to backend scenario IDs.
 */
export const SCENARIO_BY_QUEST: Record<string, string> = {
  // World 1
  quest1: "world1-quest1",
  quest2: "world1-quest2",
  quest3: "world1-quest3",
  "boss-battle": "world1-boss",
  // World 2 / Sector 02
  "dh-quest1": "world2-quest1",
  "dh-quest2": "world2-quest2",
  "dh-quest3": "world2-quest3",
  "dh-boss": "world2-boss",
};

/**
 * If the player has a saved active quest, return the scenario that should be
 * loaded so a new tab / reload / backend restart shows matching cluster state.
 * Fresh games (no active quest) return null — cluster stays empty.
 *
 * Note: restoring the *starting* scenario on every mount resets in-quest edits
 * (known World 1 issue). Sector 02 uses the same restore path so progress and
 * unlock remain consistent; mid-quest YAML/scale changes can still be lost on reload.
 */
export function getScenarioToRestore(activeQuestId?: string | null): string | null {
  if (!activeQuestId) return null;
  return SCENARIO_BY_QUEST[activeQuestId] ?? null;
}

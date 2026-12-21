/**
 * Map World 1 quest IDs to backend scenario IDs.
 */
export const SCENARIO_BY_QUEST: Record<string, string> = {
  quest1: "world1-quest1",
  quest2: "world1-quest2",
  quest3: "world1-quest3",
  "boss-battle": "world1-boss",
};

/**
 * If the player has a saved active quest, return the scenario that should be
 * loaded so a new tab / reload / backend restart shows matching cluster state.
 * Fresh games (no active quest) return null — cluster stays empty.
 */
export function getScenarioToRestore(activeQuestId?: string | null): string | null {
  if (!activeQuestId) return null;
  return SCENARIO_BY_QUEST[activeQuestId] ?? null;
}

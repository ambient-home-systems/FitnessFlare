import { mockStrings } from "../strings/mock";

/**
 * The states each mock screen can be put in, from the mock strings: the first
 * of each is where the screen opens. This file is loaded with the router, so
 * it must not import fixtures.
 */
const SCENES = mockStrings.scenes;

export type MockScreen = keyof typeof SCENES;
export type SceneOf<S extends MockScreen> = keyof (typeof SCENES)[S] & string;

export function sceneNames<S extends MockScreen>(screen: S): SceneOf<S>[] {
  return Object.keys(SCENES[screen]) as SceneOf<S>[];
}

/** The scene an address names, or the screen's first one. */
export function parseScene<S extends MockScreen>(screen: S, raw: unknown): SceneOf<S> {
  const names = sceneNames(screen);
  return (names as unknown[]).includes(raw) ? (raw as SceneOf<S>) : (names[0] as SceneOf<S>);
}

/** The search part of a mock address: the scene, left out when it is the first. */
export function sceneSearch<S extends MockScreen>(
  screen: S,
  scene: SceneOf<S>,
): Record<string, string> {
  return scene === sceneNames(screen)[0] ? {} : { scene };
}

/** For a mock route's `validateSearch`: keeps a known scene and drops anything else. */
export function validateScene(screen: MockScreen) {
  return (raw: Record<string, unknown>): { scene?: string } => {
    const scene = parseScene(screen, raw.scene);
    return scene === sceneNames(screen)[0] ? {} : { scene };
  };
}

import { mockStrings } from "../strings/mock";
import { AppLink } from "../ui/AppLink";
import { type MockScreen, type SceneOf, sceneNames, sceneSearch } from "./scenes";
import { ThemeSwitch } from "./ThemeSwitch";

const t = mockStrings.controls;

/**
 * Below a mock screen, never part of it: the screen's states, what the one on
 * show is, the theme, and the way back to the index.
 */
export function MockControls<S extends MockScreen>({
  screen,
  scene,
  path,
}: {
  screen: S;
  scene: SceneOf<S>;
  /** The mock address the states belong to. */
  path: string;
}) {
  const scenes = mockStrings.scenes[screen] as Record<string, readonly [string, string]>;
  return (
    <aside
      aria-label={t.title}
      className="mt-10 rounded-md border border-dashed border-rule-strong p-4"
    >
      <h2 className="text-body font-bold">{t.title}</h2>
      <p className="mt-1 text-footnote text-ink-secondary">{t.intro}</p>
      <ul aria-label={t.states} className="mt-3 flex flex-wrap gap-2">
        {sceneNames(screen).map((option) => (
          <li key={option}>
            <AppLink
              link={{ to: path, search: sceneSearch(screen, option) }}
              replace
              aria-current={option === scene ? "page" : undefined}
              className={`transition-ff inline-flex min-h-touch items-center rounded-pill border px-4 text-subhead font-semibold no-underline ${
                option === scene
                  ? "border-accent bg-accent text-on-accent"
                  : "border-rule-strong bg-surface text-ink hover:bg-surface-sunk"
              }`}
            >
              {scenes[option]?.[0]}
            </AppLink>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-subhead" data-testid="scene-note">
        {scenes[scene]?.[1]}
      </p>
      <div className="mt-4">
        <ThemeSwitch />
      </div>
      <AppLink
        link={{ to: "/mock" }}
        className="mt-2 inline-flex min-h-touch items-center font-semibold"
      >
        {t.all}
      </AppLink>
    </aside>
  );
}

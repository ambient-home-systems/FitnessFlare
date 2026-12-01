import { mockStrings } from "../strings/mock";
import { setThemeChoice, type ThemeChoice, useThemeChoice } from "../theme/theme";

const t = mockStrings.index;
const CHOICES: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: t.themeDevice },
  { value: "light", label: t.themeLight },
  { value: "dark", label: t.themeDark },
];

/** For reviewing both themes on one phone. The app itself follows the device. */
export function ThemeSwitch() {
  const choice = useThemeChoice();
  return (
    <fieldset className="flex items-center gap-1 rounded-sm border border-rule-strong bg-surface p-1">
      <legend className="sr-only">{t.theme}</legend>
      {CHOICES.map(({ value, label }) => (
        <label
          key={value}
          className={`transition-ff grid min-h-touch min-w-touch flex-1 cursor-pointer place-items-center rounded-sm px-3 text-subhead font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus ${
            choice === value ? "bg-accent text-on-accent" : "text-ink hover:bg-surface-sunk"
          }`}
        >
          <input
            type="radio"
            name="theme"
            value={value}
            checked={choice === value}
            onChange={() => setThemeChoice(value)}
            className="sr-only"
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

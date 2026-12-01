import { strings } from "../../strings";

/**
 * The name a new passkey is given: the kind of device it was made on, so a
 * member with several can tell them apart. Undefined where the browser does
 * not say, and the passkey is then listed as "Passkey".
 */
export function deviceName(userAgent: string = navigator.userAgent): string | undefined {
  const names = strings.passkeys.deviceNames;
  if (/\biPhone\b/.test(userAgent)) return names.iPhone;
  if (/\biPad\b/.test(userAgent)) return names.iPad;
  // An iPad asks for the desktop site by default and says it is a Mac; a Mac has no touch screen.
  if (/\bMacintosh\b/.test(userAgent)) {
    return typeof navigator !== "undefined" && navigator.maxTouchPoints > 1
      ? names.iPad
      : names.mac;
  }
  return undefined;
}

/**
 * Structural shape accepted for a stored preference: `language[-script][-region]`
 * (BCP 47 without extensions, private use, or variants). Anything richer is
 * rejected so the stored value stays a simple, predictable tag.
 */
const SUPPORTED_TAG_PATTERN = /^[a-z]{2,3}(-[a-z]{4})?(-[a-z]{2}|-\d{3})?$/i;

/**
 * Returns the canonical form of a BCP 47 tag, or `null` when the input is not
 * a well-formed tag in the supported shape. Equivalent spellings such as
 * `en-us`, `EN_US` and `en-US` all canonicalize to `en-US`; legacy aliases
 * (e.g. `iw`) map to their current subtag (`he`) via `Intl.getCanonicalLocales`.
 */
export function canonicalizeLanguageTag(input: string): string | null {
  const candidate = input.trim().replace(/_/g, '-');
  let canonical: string | undefined;
  try {
    [canonical] = Intl.getCanonicalLocales(candidate);
  } catch {
    return null;
  }
  if (canonical === undefined || !SUPPORTED_TAG_PATTERN.test(canonical)) {
    return null;
  }
  return canonical;
}

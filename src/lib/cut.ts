/** Did no answer come at all? In the words of Chrome, Firefox and Safari, also for a part of the site that was not loaded yet. */
export const isCut = (e: unknown) => /failed to fetch|network ?error|network connection was lost|error in (?:input|body) stream|load failed|imported module|importing a module/i.test(e instanceof Error ? e.message : '')

/** Every sentence that a review draws of a step, as it is read on the screen: with what came to one of them last, and without what only takes its room. @param {import('../../src/lib/types.ts').Past} past */
export const sentencesOf = ({ says }) => says.map(({ about, words, more }) => [about, words, more?.words].filter(Boolean).join(' '));

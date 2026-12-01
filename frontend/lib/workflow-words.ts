/** The engine calls a finished request "posted". For some kinds of request people say something else. */
const DONE: Record<string, string> = { EXP: "Released" };

/** The word for a finished request of this type, or undefined to keep the usual one. */
export const doneWord = (documentType: string): string | undefined => DONE[documentType];
/** Badge label for a request's state, or undefined to keep the usual one. */
export const stateLabel = (documentType: string, state: string): string | undefined => (state === "posted" ? doneWord(documentType) : undefined);

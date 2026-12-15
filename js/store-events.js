// Локальные события вкладки. Данные дневника через них не передаются.
export const storeEvents = new EventTarget();

export function notifyCommit(kind) {
  storeEvents.dispatchEvent(new CustomEvent('commit', {detail:kind}));
}

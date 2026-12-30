export function compactDisplay() {
  return typeof window !== 'undefined' &&
    window.matchMedia?.('(pointer: coarse), (max-width: 760px)')?.matches === true;
}

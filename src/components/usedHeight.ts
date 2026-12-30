/**
 * How much of a page made with a layout is in use, from the top, in the
 * page's own pixels: the empty rows at its end are left out. A page with a
 * chosen format (portrait or landscape) is always whole.
 */
export function usedHeight(sheet: HTMLElement) {
  const whole = sheet.offsetHeight;
  if (sheet.dataset.orientation || !whole) return whole;
  const box = sheet.getBoundingClientRect();
  // The sheet may be shown smaller than it was laid out.
  const scale = box.height / whole;
  const bottoms = [
    ...sheet.querySelectorAll(".board-slot.filled, .book-element"),
  ].map((element) => element.getBoundingClientRect().bottom - box.top);
  if (!bottoms.length || !scale) return whole;
  const margin = parseFloat(getComputedStyle(sheet).paddingBottom) || 0;
  return Math.min(whole, Math.max(...bottoms) / scale + margin);
}

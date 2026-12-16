/**
 * The text of the tooltip of the «i» named `label` inside `root` (R542), or `undefined` when there
 * is no such «i» or it is not described by its tooltip. Its paragraphs are joined by a line break.
 */
export function infoText(root: ParentNode, label: string): string | undefined {
  const info = [...root.querySelectorAll('button.info-button')].find(
    (b) => b.getAttribute('aria-label') === label,
  );
  const tip = info?.parentElement?.querySelector('[role="tooltip"]');
  if (tip === null || tip === undefined || tip.id !== info?.getAttribute('aria-describedby')) {
    return undefined;
  }
  return [...tip.querySelectorAll('.legend-paragraph')].map((p) => p.textContent).join('\n');
}

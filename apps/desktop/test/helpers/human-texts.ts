import ts from 'typescript';

/**
 * The texts for a person in a TypeScript source (plan 106): string literals and templates that
 * read like words on a screen. A heuristic, good for a guard, not a proof: a text is one with a
 * capitalised word, an accented letter or a typographic mark («», ’, …), or three plain lower-case
 * words in a row. Not counted: imports, types, property names, thrown errors (for programmers),
 * CSS classes and selectors by their position, and the names of keys in a comparison. One or two
 * lower-case words without accents («di», «tu sei») are not seen: the `en` tests are the net there.
 */
export function humanTexts(fileName: string, source: string): string[] {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isImportDeclaration(node) ||
      ts.isExportDeclaration(node) ||
      ts.isTypeNode(node) ||
      ts.isThrowStatement(node)
    ) {
      return;
    }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      if (!isCode(node) && looksHuman(node.text)) found.push(node.text);
      return;
    }
    if (ts.isTemplateExpression(node)) {
      const text = node.head.text + node.templateSpans.map((s) => `{}${s.literal.text}`).join('');
      if (looksHuman(text)) found.push(text);
      // The values inside may hold other texts.
      for (const span of node.templateSpans) visit(span.expression);
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

const KEYS = new Set([
  'Enter',
  'Escape',
  'Tab',
  'Home',
  'End',
  'Backspace',
  'Delete',
  'Shift',
  'Control',
  'Alt',
  'Meta',
]);
/** Calls whose every string is a selector or a class. */
const CODE_CALLS = new Set([
  'querySelector',
  'querySelectorAll',
  'closest',
  'matches',
  'add',
  'remove',
  'toggle',
  'contains',
  'getElementById',
  'createElement',
]);

export function looksHuman(text: string): boolean {
  return (
    /[À-ÖØ-öø-ÿ«»’“”…]/.test(text) ||
    /(^|[^A-Za-z0-9_-])[A-Z][a-z]+(?![A-Za-z0-9_-]*[A-Z_-])/.test(text) ||
    /(^|[^a-z0-9_-])[a-z]{2,}( [a-z']+){2,}($|[ .,:;!?])/.test(text)
  );
}

/** A string that is code by where it stands. */
function isCode(node: ts.Node): boolean {
  const parent = node.parent;
  // `{ 'a-key': … }`, `x['key']`.
  if (ts.isPropertyAssignment(parent) && parent.name === node) return true;
  if (ts.isElementAccessExpression(parent) && parent.argumentExpression === node) return true;
  // `event.key === 'Enter'`, `case 'Escape':`.
  if (
    (ts.isBinaryExpression(parent) || ts.isCaseClause(parent)) &&
    KEYS.has((node as ts.StringLiteral).text.replace(/^Arrow/, ''))
  ) {
    return true;
  }
  if (ts.isBinaryExpression(parent) && ts.isPropertyAccessExpression(parent.left)) {
    // `node.className = 'a b c'`.
    if (parent.left.name.text === 'className') return true;
  }
  if (ts.isCallExpression(parent)) {
    const callee = parent.expression;
    const name = ts.isPropertyAccessExpression(callee)
      ? callee.name.text
      : ts.isIdentifier(callee)
        ? callee.text
        : '';
    if (CODE_CALLS.has(name)) return true;
    // `el(tag, classes, text)` of view-util.ts.
    if (name === 'el' && parent.arguments.indexOf(node as ts.Expression) < 2) return true;
  }
  return false;
}

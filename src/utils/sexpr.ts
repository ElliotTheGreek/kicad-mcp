/** A small structural parser: quoted atoms retain their escaping on round-trip. */
export type SExpr = string | SExpr[];
export function parseSExpr(source: string): SExpr[] {
  const tokens: string[] = [];
  const lexer = /\s+|"(?:\\.|[^"\\])*"|[()]|[^\s()"]+/gy;
  let offset = 0;
  while (offset < source.length) {
    lexer.lastIndex = offset;
    const match = lexer.exec(source);
    if (!match) throw new Error(`Invalid or unterminated string at offset ${offset}`);
    if (match[0].trim()) tokens.push(match[0]);
    offset = lexer.lastIndex;
  }
  let index = 0;
  function read(): SExpr {
    const token = tokens[index++];
    if (token === '(') {
      const children: SExpr[] = [];
      while (index < tokens.length && tokens[index] !== ')') children.push(read());
      if (tokens[index++] !== ')') throw new Error('Unclosed S-expression');
      return children;
    }
    if (!token || token === ')') throw new Error('Unexpected end or closing parenthesis');
    return token;
  }
  const root = read();
  if (!Array.isArray(root) || index !== tokens.length) throw new Error('Expected one S-expression root');
  return root;
}
export const sexprText = (node: SExpr): string => Array.isArray(node) ? `(${node.map(sexprText).join(' ')})` : node;
export const atom = (node: SExpr | undefined): string => typeof node === 'string' ? (node.startsWith('"') ? JSON.parse(node) : node) : '';
export const children = (node: SExpr[], tag: string): SExpr[][] => node.filter((n): n is SExpr[] => Array.isArray(n) && n[0] === tag);
export const child = (node: SExpr[], tag: string): SExpr[] | undefined => children(node, tag)[0];

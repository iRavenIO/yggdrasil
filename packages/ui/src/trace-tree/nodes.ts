// The spans of a trace as a tree. Ids and parents are a caller's own words, so nothing here trusts
// them: a parent that is missing, a circle and an id that comes twice all end in a tree, and nothing
// recurses.

export interface SpanNode {
  span: string;
  parent: string;
  kind: string;
  name: string;
  /** Milliseconds since 1970. */
  at: number;
  ms: number;
  /** The part of it that went on tries that failed. */
  lost?: number;
  status: 'ok' | 'error';
  credits: number;
  children: SpanNode[];
}

export function buildTree(spans: Omit<SpanNode, 'children'>[]): SpanNode[] {
  const byId = new Map<string, SpanNode>();
  for (const one of spans) {
    if (!byId.has(one.span)) byId.set(one.span, { ...one, children: [] });
  }
  const all = [...byId.values()].sort((a, b) => a.at - b.at);
  const children = new Map<string, SpanNode[]>();
  const roots: SpanNode[] = [];
  for (const node of all) {
    if (node.parent === node.span || !byId.has(node.parent)) roots.push(node);
    else {
      const list = children.get(node.parent);
      if (list) list.push(node);
      else children.set(node.parent, [node]);
    }
  }
  const seen = new Set<string>();
  const grow = (root: SpanNode) => {
    seen.add(root.span);
    const open = [root];
    while (open.length > 0) {
      const node = open.pop()!;
      for (const child of children.get(node.span) ?? []) {
        if (seen.has(child.span)) continue;
        seen.add(child.span);
        node.children.push(child);
        open.push(child);
      }
    }
  };
  roots.forEach(grow);
  // What is left stands in a circle: it is shown as well.
  for (const node of all) {
    if (seen.has(node.span)) continue;
    roots.push(node);
    grow(node);
  }
  return roots;
}

export interface Row {
  node: SpanNode;
  depth: number;
  posinset: number;
  setsize: number;
}

/** The rows in the order of the tree. Only the branches that are open are entered. */
export function rows(roots: SpanNode[], isOpen: (node: SpanNode, depth: number) => boolean): Row[] {
  const out: Row[] = [];
  const stack: Row[] = [];
  const push = (list: SpanNode[], depth: number) => {
    for (let index = list.length - 1; index >= 0; index -= 1) {
      stack.push({ node: list[index]!, depth, posinset: index + 1, setsize: list.length });
    }
  };
  push(roots, 0);
  while (stack.length > 0) {
    const row = stack.pop()!;
    out.push(row);
    if (row.node.children.length && isOpen(row.node, row.depth)) {
      push(row.node.children, row.depth + 1);
    }
  }
  return out;
}

/** The spans above one span, the nearest first. */
export function above(roots: SpanNode[], span: string): string[] {
  const parents = new Map<string, string>();
  for (const { node } of rows(roots, () => true)) {
    for (const child of node.children) parents.set(child.span, node.span);
  }
  const out: string[] = [];
  for (let one = parents.get(span); one !== undefined; one = parents.get(one)) out.push(one);
  return out;
}

const number = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/** One axis from the first start to the last end: where each bar stands, in percent. */
export function bars(spans: SpanNode[]) {
  let start = Infinity;
  let end = -Infinity;
  for (const one of spans) {
    start = Math.min(start, one.at);
    end = Math.max(end, one.at + number(one.ms));
  }
  const total = Math.max(1, end - start);
  return spans.map((node) => ({
    node,
    after: node.at - start,
    left: (100 * (node.at - start)) / total,
    width: (100 * number(node.ms)) / total,
    lost: (100 * Math.min(number(node.lost ?? 0), number(node.ms))) / total,
  }));
}

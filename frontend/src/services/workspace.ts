// History state can be edited. Only resume known routes, never an arbitrary URL.
export function isWorkspace(path: unknown): path is string {
  return typeof path === 'string' && /^\/(?:duel|profile|admin|practice\/\d+)\/?(?:[?#].*)?$/i.test(path)
}

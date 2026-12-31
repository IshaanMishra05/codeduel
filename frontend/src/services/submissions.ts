// Scope each receipt by the editor's owner, workspace, problem and language.
// Never duplicate the source in session storage. A reload only offers a manual retry.
export interface Receipt {
  requestId: string
  fingerprint: string
  expires: number
}

const memory = new Map<string, Receipt | null>()
const prefix = 'codeduel:submission:'

export async function fingerprint(source: string) {
  const bytes = new TextEncoder().encode(source)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
}

export function readReceipt(scope: string): Receipt | null {
  try {
    const receipt = memory.has(scope)
      ? memory.get(scope)
      : JSON.parse(sessionStorage.getItem(prefix + scope) ?? 'null')
    if (typeof receipt?.requestId === 'string' && typeof receipt.fingerprint === 'string'
        && Number.isFinite(receipt.expires) && receipt.expires > Date.now()) return receipt
  } catch {
    // A blocked store or corrupt entry cannot identify a previous request.
  }
  return null
}

export function saveReceipt(scope: string, receipt: Receipt | null) {
  memory.set(scope, receipt)
  try {
    if (receipt) sessionStorage.setItem(prefix + scope, JSON.stringify(receipt))
    else sessionStorage.removeItem(prefix + scope)
  } catch {
    // Retry still works in this tab while the application stays open.
  }
}

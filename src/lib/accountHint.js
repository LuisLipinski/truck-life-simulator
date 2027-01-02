// Só lembra se este navegador já teve alguém conectado. Não guarda credencial nem identidade.
// Com isso, quem joga sem conta não espera o servidor acordar para usar o simulador.
const HINT_KEY = 'tls_account_hint'
const IMPORT_REGISTRY_PREFIX = 'truck_life_career_imports_v1_'

export function rememberAccount() {
  try { localStorage.setItem(HINT_KEY, '1') } catch { /* sem armazenamento, o app só espera um pouco mais */ }
}

export function forgetAccount() {
  try { localStorage.setItem(HINT_KEY, '0') } catch { /* idem */ }
}

export function accountExpected() {
  try {
    const hint = localStorage.getItem(HINT_KEY)
    if (hint !== null) return hint === '1'
    return Object.keys(localStorage).some((key) => key.startsWith(IMPORT_REGISTRY_PREFIX))
  } catch {
    return false
  }
}

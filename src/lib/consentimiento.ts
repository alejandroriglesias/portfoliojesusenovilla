/**
 * Consentimiento de cookies y almacenamiento (solo en el navegador).
 *
 * - «Necesarias» siempre activas: transiciones entre páginas y este registro.
 * - «Preferencias» opcional: recordar la vista de la página Obra y el modo
 *   noche (sin permiso, el modo elegido solo dura la visita).
 * - «Estadísticas» opcional: Google Analytics 4, solo si hay ID en Ajustes.
 * - La elección caduca a los 12 meses y se vuelve a preguntar.
 * - Los scripts que necesitan permiso se escriben como
 *   <script type="text/plain" data-cookies="estadisticas">…</script>
 *   y solo se ejecutan cuando su categoría está aceptada.
 */
export type Categoria = 'preferencias' | 'estadisticas';

export interface Consentimiento {
  v: number;
  /** Fecha ISO de la elección. */
  fecha: string;
  preferencias: boolean;
  estadisticas: boolean;
}

const CLAVE = 'cookies:consentimiento';
// 2: se añadió «Estadísticas»; quien eligió antes vuelve a ver el aviso.
const VERSION = 2;
const VIGENCIA_MS = 365 * 24 * 60 * 60 * 1000;
/** Datos guardados que dependen de «Preferencias»: se borran si se rechaza. */
const DE_PREFERENCIAS = ['obra:modo', 'obra:vista', 'tema'];

export const EVENTO_CAMBIO = 'cookies:cambio';
export const EVENTO_ABRIR = 'cookies:abrir';

export function leerConsentimiento(): Consentimiento | null {
  try {
    const c = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Consentimiento | null;
    if (!c || c.v !== VERSION) return null;
    if (Date.now() - new Date(c.fecha).getTime() > VIGENCIA_MS) return null;
    return c;
  } catch {
    return null;
  }
}

export function permite(categoria: Categoria) {
  return leerConsentimiento()?.[categoria] === true;
}

export function guardarConsentimiento(elegido: { preferencias: boolean; estadisticas: boolean }) {
  const c: Consentimiento = { v: VERSION, fecha: new Date().toISOString(), ...elegido };
  try {
    localStorage.setItem(CLAVE, JSON.stringify(c));
    if (!c.preferencias) DE_PREFERENCIAS.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* almacenamiento bloqueado: la elección vale solo para esta visita */
  }
  if (!c.estadisticas) apagarAnalytics();
  activarScripts(c);
  document.dispatchEvent(new CustomEvent<Consentimiento>(EVENTO_CAMBIO, { detail: c }));
  return c;
}

/** Ejecuta los scripts en espera cuya categoría ya está aceptada. */
export function activarScripts(c = leerConsentimiento()) {
  if (!c) return;
  document.querySelectorAll<HTMLScriptElement>('script[type="text/plain"][data-cookies]').forEach((viejo) => {
    const cat = viejo.dataset.cookies as Categoria;
    if (c[cat] !== true) return;
    const nuevo = document.createElement('script');
    [...viejo.attributes].forEach((a) => a.name !== 'type' && nuevo.setAttribute(a.name, a.value));
    nuevo.textContent = viejo.textContent;
    viejo.replaceWith(nuevo);
  });
}

/**
 * Si se retira el permiso de estadísticas: Analytics deja de enviar datos en
 * esta página y se borran sus cookies (_ga, _ga_<ID>).
 */
function apagarAnalytics() {
  const id = document.querySelector<HTMLScriptElement>('script[data-ga]')?.dataset.ga;
  if (id) (window as unknown as Record<string, boolean>)[`ga-disable-${id}`] = true;
  const dominio = location.hostname.replace(/^www./, '');
  document.cookie
    .split(';')
    .map((c) => c.split('=')[0].trim())
    .filter((n) => n === '_ga' || n.startsWith('_ga_') || n === '_gid')
    .forEach((n) => {
      for (const d of ['', `; domain=${dominio}`, `; domain=.${dominio}`])
        document.cookie = `${n}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d}`;
    });
}

/** Abre el aviso de cookies con los ajustes desplegados (enlace del pie). */
export function abrirAjustesCookies() {
  document.dispatchEvent(new Event(EVENTO_ABRIR));
}

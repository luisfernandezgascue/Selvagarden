// Notificaciones en este móvil: saber cómo están, encenderlas y apagarlas.
import { supabase } from './supabase';
import { isAdmin } from './admin';

// Mientras se prueban, solo las ve el equipo. Para abrirlas a todos: true.
const PARA_TODOS = false;
export const puedeAvisos = (customer) => PARA_TODOS || isAdmin(customer) || customer?.es_jardinero === true;

const esIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const instalada = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
const hayPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** 'encendidos', 'apagados', 'bloqueados', 'instalar' (iPhone sin la app en la pantalla de inicio) o 'no' (este navegador no puede). */
export async function estadoAvisos() {
  if (!hayPush()) return esIphone() && !instalada() ? 'instalar' : 'no';
  if (Notification.permission === 'denied') return 'bloqueados';
  if (Notification.permission !== 'granted') return 'apagados';
  try { const sw = await navigator.serviceWorker.getRegistration(); return (await sw?.pushManager.getSubscription()) ? 'encendidos' : 'apagados'; } catch { return 'apagados'; }
}

async function llamar(accion) {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch('/api/avisos', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` }, body: JSON.stringify({ accion }) });
  const data = await res.json().catch(() => ({})); if (!res.ok) throw new Error(data.error || 'Ahora mismo no se puede. Prueba en unos minutos.'); return data;
}
const aBytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const mismaClave = (sus, clave) => { const a = sus.options?.applicationServerKey; if (!a) return true; const x = new Uint8Array(a); const y = aBytes(clave); return x.length === y.length && x.every((v, i) => v === y[i]); };

/** Pide permiso y apunta este móvil. Tiene que salir directamente de un toque: el iPhone no deja pedirlo de otra forma. */
export async function encenderAvisos() {
  if (await Notification.requestPermission() !== 'granted') return estadoAvisos();
  const tarde = new Promise((_, no) => { setTimeout(() => no(new Error('El móvil no ha respondido. Cierra la app, ábrela y prueba otra vez.')), 12_000); });
  const [sw, { clave }] = await Promise.race([Promise.all([navigator.serviceWorker.ready, llamar('clave')]), tarde]);
  let sus = await sw.pushManager.getSubscription();
  if (sus && !mismaClave(sus, clave)) { await sus.unsubscribe(); sus = null; }
  sus ||= await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(clave) });
  const { endpoint, keys } = sus.toJSON();
  const { error } = await supabase.rpc('apuntar_avisos', { direccion: endpoint, clave: keys.p256dh, secreto: keys.auth });
  if (error) { await sus.unsubscribe().catch(() => {}); console.error('[avisos] apuntar:', error.message); throw new Error('No se han podido encender. Prueba otra vez.'); }
  return 'encendidos';
}

export async function apagarAvisos() {
  try {
    const sw = await navigator.serviceWorker?.getRegistration(); const sus = await sw?.pushManager?.getSubscription(); if (!sus) return;
    await supabase.from('push_subscriptions').delete().eq('endpoint', sus.endpoint); await sus.unsubscribe();
  } catch (e) { console.error('[avisos] apagar:', e.message); } finally { numeroEnIcono(0); }
}

export const probarAviso = () => llamar('prueba');

/** Apunta que hoy ha mirado sus plantas: así se le sigue avisando con normalidad. */
export async function anotarVisto() {
  if (!hayPush() || Notification.permission !== 'granted') return;
  const { error } = await supabase.rpc('anotar_visto'); if (error) console.error('[avisos] visto:', error.message);
}
/** El número rojo del icono: las plantas que faltan hoy. */
export function numeroEnIcono(n) { try { if (!('Notification' in window) || Notification.permission !== 'granted') return; if (n > 0) navigator.setAppBadge?.(n)?.catch?.(() => {}); else navigator.clearAppBadge?.()?.catch?.(() => {}); } catch { /* no todos los móviles lo tienen */ } }

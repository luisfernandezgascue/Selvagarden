// «Casa compartida»: hablar con la base de datos. Todo pasa por funciones del servidor; la app no toca las tablas de casas.
import { supabase } from './supabase';
import { isAdmin } from './admin';
import { FALLOS_CASA, compartida } from './casa-datos';

// Mientras se prueba, solo invita el equipo. Quien entra con su invitación también ve la casa. Para abrirlo a todos: true.
const PARA_TODOS = false;
export const puedeCompartir = (customer, casa) => PARA_TODOS || isAdmin(customer) || compartida(casa);

const SIN_CONEXION = 'No se ha podido hacer. Mira tu conexión y prueba otra vez.';
export const conAviso = (aviso) => Object.assign(new Error(aviso), { aviso });
async function llamar(funcion, datos) {
  const { data, error } = await supabase.rpc(funcion, datos);
  if (error) { console.error('[casa]', funcion, error.message); throw conAviso(SIN_CONEXION); }
  if (data?.error) throw conAviso(FALLOS_CASA[data.error] || SIN_CONEXION);
  return data;
}
export async function verCasa() { const { data, error } = await supabase.rpc('ver_casa'); if (error) throw new Error(error.message); return data; }
export const invitar = () => llamar('invitar_a_casa');
export const anularInvitaciones = () => llamar('anular_invitaciones');
export const mirarCodigo = (codigo) => llamar('entrar_en_casa', { codigo });
export const entrarEnCasa = (codigo) => llamar('entrar_en_casa', { codigo, aceptar: true });
export const salirDeCasa = () => llamar('salir_de_casa');
export const sacarDeCasa = (persona) => llamar('sacar_de_casa', { persona });
export const juntarPlantas = (una, otra) => llamar('juntar_plantas', { una, otra });

import { ADMIN_EMAILS } from '../../src/lib/admin.js';

/** Devuelve el usuario si la petición trae una sesión válida de administrador; si no, null. */
export async function administrador(req, supabase) {
  const token = /^Bearer (.+)$/.exec(req.headers?.authorization || '')?.[1];
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  const user = data?.user;
  if (error || !user?.email || !user.email_confirmed_at) return null;
  return ADMIN_EMAILS.includes(user.email.toLowerCase()) ? user : null;
}

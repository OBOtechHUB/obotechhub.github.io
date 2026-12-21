/*
 * Nota spese – pagina solo per l'amministratore (OBO Hub).
 * Accesso: sessione + Microsoft Authenticator (aal2) + e_admin, come Progetti in area e Manutenzione app.
 * Dopo il controllo avvia l'app (app.js → window.avviaNotaSpese) con lo stesso client: i dati stanno nel database (SQL 26).
 */
import { CONFIG } from "../config.js";
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";

const $ = (id) => document.getElementById(id);

async function accesso() {
  const msg = (t) => { $("cancelloMsg").textContent = t; $("cancelloBtn").hidden = false; };
  let supabase;
  try {
    supabase = createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true } });
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) return msg("Questa pagina è solo per gli amministratori. Entra da OBO Hub.");
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const { data: admin } = await supabase.rpc("e_admin");
    if (aal?.currentLevel !== "aal2" || admin !== true) return msg("Questa pagina è solo per gli amministratori, con l'accesso confermato da Microsoft Authenticator.");
  } catch (e) { return msg("Non riesco a verificare l'accesso. Riprova da OBO Hub."); }
  $("cancello").hidden = true; $("app").hidden = false;
  if (typeof window.avviaNotaSpese === "function") window.avviaNotaSpese(supabase);
}
accesso();

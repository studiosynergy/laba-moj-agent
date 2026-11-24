import { supabaseUzytkownika } from "@/lib/auth";

// Lekcja 7, W1: wylogowanie kończy sesję w Supabase i kasuje ciasteczka sesji.
export async function POST() {
  try {
    const supabase = await supabaseUzytkownika();
    await supabase.auth.signOut();
  } catch (error) {
    console.error("Błąd wylogowania:", error);
  }
  return Response.json({ ok: true });
}

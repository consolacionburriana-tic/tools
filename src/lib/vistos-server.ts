import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { authVistos } from '@/db/schema';

// «Esto ya lo ha visto» por persona (tabla auth_vistos), para lo que debe salir una sola vez
// entre en el dispositivo que entre. Si la tabla aún no está en Neon, `yaVisto` devuelve null
// y quien llama decide (la bienvenida vuelve a su cookie de antes): nunca rompe la página.

export async function yaVisto(email: string, clave: string): Promise<boolean | null> {
  try {
    const filas = await db
      .select({ clave: authVistos.clave })
      .from(authVistos)
      .where(and(eq(authVistos.email, email.toLowerCase()), eq(authVistos.clave, clave)))
      .limit(1);
    return filas.length > 0;
  } catch {
    return null;
  }
}

export async function marcarVisto(email: string, clave: string): Promise<void> {
  try {
    await db.insert(authVistos).values({ email: email.toLowerCase(), clave }).onConflictDoNothing();
  } catch {
    // Sin la tabla, queda la cookie: no es motivo para fallar.
  }
}

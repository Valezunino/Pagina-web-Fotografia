import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { albums } from "@/db/schema";
import { albumSessionCookie, checkAlbumPassword, getAlbumConfig } from "@/lib/private-albums";

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug.length > 200) return NextResponse.json({ error: "Acceso inválido." }, { status: 404 });
  const payload = (await request.json().catch(() => null)) as { password?: unknown } | null;
  if (!payload || typeof payload.password !== "string" || payload.password.length > 128) {
    return NextResponse.json({ error: "Ingresá una contraseña válida." }, { status: 400 });
  }
  try {
    const [album] = await getDb().select({ id: albums.id, published: albums.published })
      .from(albums).where(eq(albums.slug, slug)).limit(1);
    if (!album?.published) return NextResponse.json({ error: "Carpeta no disponible." }, { status: 404 });
    const config = await getAlbumConfig(album.id);
    if (!config || config.mode !== "password") return NextResponse.json({ error: "Carpeta no disponible." }, { status: 404 });
    const valid = checkAlbumPassword(config, payload.password);
    if (!valid) return NextResponse.json({ error: "Contraseña incorrecta." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    const response = NextResponse.json({ ok: true });
    const cookie = await albumSessionCookie(album.id, config);
    response.cookies.set(cookie.name, cookie.value, cookie.options);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch {
    return NextResponse.json({ error: "No se pudo verificar el acceso." }, { status: 503 });
  }
}

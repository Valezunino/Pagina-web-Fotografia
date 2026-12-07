import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { albums } from "@/db/schema";
import { albumSessionCookie, checkLinkToken, getAlbumConfig } from "@/lib/private-albums";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string; token: string }> }) {
  const { slug, token } = await params;
  if (slug.length > 200 || token.length > 200) return new Response("Enlace inválido", { status: 404 });
  try {
    const [album] = await getDb().select({ id: albums.id, published: albums.published })
      .from(albums).where(eq(albums.slug, slug)).limit(1);
    if (!album || !album.published) return new Response("Enlace no disponible", { status: 404 });
    const config = await getAlbumConfig(album.id);
    if (!config || !checkLinkToken(config, token)) return new Response("Enlace no disponible", { status: 404 });
    const destination = new URL(`/colecciones/${encodeURIComponent(slug)}`, request.url);
    const response = NextResponse.redirect(destination, { status: 303 });
    const cookie = await albumSessionCookie(album.id, config);
    response.cookies.set(cookie.name, cookie.value, cookie.options);
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  } catch {
    return new Response("El acceso privado no está disponible.", { status: 503 });
  }
}

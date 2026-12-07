import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { albums, siteSettings } from "@/db/schema";
import { uniqueAlbumSlug } from "@/lib/album-slug";
import { isAdmin } from "@/lib/admin-auth";
import { adminAlbumData, createAlbumConfig, getAlbumConfigs, privateAlbumKey, type AlbumAccessMode } from "@/lib/private-albums";

export async function GET() {
  if (!(await isAdmin())) return Response.json({ error: "No autorizado." }, { status: 401 });
  try {
    const rows = await getDb().select().from(albums).orderBy(asc(albums.sortOrder), desc(albums.createdAt));
    const configs = await getAlbumConfigs(rows.map((album) => album.id));
    return Response.json({ albums: rows.map((album) => adminAlbumData(album, configs.get(album.id))) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "La base de datos todavía no está disponible." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!(await isAdmin())) return Response.json({ error: "No autorizado." }, { status: 401 });
  const payload = (await request.json().catch(() => null)) as {
    title?: string; description?: string; accessMode?: AlbumAccessMode; password?: string;
  } | null;
  const title = payload?.title?.trim() ?? "";
  const description = payload?.description?.trim() ?? "";
  const mode = payload?.accessMode ?? "public";
  if (title.length < 3 || title.length > 120) {
    return Response.json({ error: "El nombre debe tener entre 3 y 120 caracteres." }, { status: 400 });
  }
  if (description.length > 500) {
    return Response.json({ error: "La descripción puede tener hasta 500 caracteres." }, { status: 400 });
  }
  if (!["public", "link", "password"].includes(mode)) {
    return Response.json({ error: "Seleccioná un acceso válido." }, { status: 400 });
  }

  try {
    const config = mode === "public" ? null : createAlbumConfig(mode, payload?.password);
    const db = getDb();
    const [firstAlbum] = await db.select({ sortOrder: albums.sortOrder }).from(albums).orderBy(asc(albums.sortOrder)).limit(1);
    const id = crypto.randomUUID();
    const slug = await uniqueAlbumSlug(title);
    const album = await db.transaction(async (tx) => {
      const [saved] = await tx.insert(albums).values({
        id, slug, title, description, published: true, sortOrder: (firstAlbum?.sortOrder ?? 1) - 1,
      }).returning();
      if (config) await tx.insert(siteSettings).values({ key: privateAlbumKey(id), value: JSON.stringify(config) });
      return saved;
    });
    return Response.json({ album: adminAlbumData(album, config) }, { status: 201 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "No pudimos crear la carpeta." }, { status: 500 });
  }
}

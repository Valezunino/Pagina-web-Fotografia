import { count, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { albums, photos, siteSettings } from "@/db/schema";
import { uniqueAlbumSlug } from "@/lib/album-slug";
import { isAdmin } from "@/lib/admin-auth";
import { adminAlbumData, createAlbumConfig, getAlbumConfig, privateAlbumKey, type AlbumAccessMode } from "@/lib/private-albums";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return Response.json({ error: "No autorizado." }, { status: 401 });
  const { id } = await params;
  const payload = (await request.json().catch(() => null)) as {
    title?: string; description?: string; published?: boolean;
    accessMode?: AlbumAccessMode; password?: string; rotateLink?: boolean;
  } | null;
  if (!payload) return Response.json({ error: "Datos inválidos." }, { status: 400 });
  if (payload.accessMode !== undefined && !["public", "link", "password"].includes(payload.accessMode)) {
    return Response.json({ error: "Modo de acceso inválido." }, { status: 400 });
  }
  const update: Partial<typeof albums.$inferInsert> = {};
  if (payload.title !== undefined) {
    const title = payload.title.trim();
    if (title.length < 3 || title.length > 120) {
      return Response.json({ error: "El nombre debe tener entre 3 y 120 caracteres." }, { status: 400 });
    }
    update.title = title;
    update.slug = await uniqueAlbumSlug(title, id);
  }
  if (payload.description !== undefined) {
    const description = payload.description.trim();
    if (description.length > 500) {
      return Response.json({ error: "La descripción puede tener hasta 500 caracteres." }, { status: 400 });
    }
    update.description = description;
  }
  if (typeof payload.published === "boolean") update.published = payload.published;

  try {
    const oldConfig = await getAlbumConfig(id);
    const mode = payload.accessMode ?? oldConfig?.mode ?? "public";
    if (payload.rotateLink && mode !== "link") {
      return Response.json({ error: "Solo las carpetas privadas por enlace pueden renovar el enlace." }, { status: 400 });
    }
    const regenerate = payload.accessMode !== undefined && payload.accessMode !== (oldConfig?.mode ?? "public")
      || (mode === "password" && !!payload.password)
      || (mode === "link" && !!payload.rotateLink);
    const config = regenerate ? (mode === "public" ? null : createAlbumConfig(mode, payload.password)) : oldConfig;
    if (!Object.keys(update).length && !regenerate) {
      return Response.json({ error: "No hay cambios para guardar." }, { status: 400 });
    }

    const db = getDb();
    const updated = await db.transaction(async (tx) => {
      const [album] = Object.keys(update).length
        ? await tx.update(albums).set(update).where(eq(albums.id, id)).returning()
        : await tx.select().from(albums).where(eq(albums.id, id)).limit(1);
      if (!album) return null;
      if (regenerate) {
        if (!config) await tx.delete(siteSettings).where(eq(siteSettings.key, privateAlbumKey(id)));
        else await tx.insert(siteSettings).values({ key: privateAlbumKey(id), value: JSON.stringify(config) })
          .onConflictDoUpdate({ target: siteSettings.key, set: { value: JSON.stringify(config), updatedAt: new Date() } });
      }
      return adminAlbumData(album, config);
    });
    if (!updated) return Response.json({ error: "Carpeta no encontrada." }, { status: 404 });
    return Response.json({ album: updated }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "No pudimos guardar la carpeta." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return Response.json({ error: "No autorizado." }, { status: 401 });
  const { id } = await params;
  const db = getDb();
  const [photoTotal] = await db.select({ value: count() }).from(photos).where(eq(photos.albumId, id));
  if ((photoTotal?.value ?? 0) > 0) {
    return Response.json({ error: "La carpeta contiene fotos. Eliminá o mové esas fotos antes de borrar la carpeta." }, { status: 409 });
  }
  const deleted = await db.transaction(async (tx) => {
    const [album] = await tx.delete(albums).where(eq(albums.id, id)).returning({ id: albums.id });
    if (album) await tx.delete(siteSettings).where(eq(siteSettings.key, privateAlbumKey(id)));
    return album;
  });
  if (!deleted) return Response.json({ error: "Carpeta no encontrada." }, { status: 404 });
  return Response.json({ ok: true });
}

import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { albums, photos } from "@/db/schema";
import { canAccessAlbum, getAlbumConfig, getAlbumConfigs } from "@/lib/private-albums";
import type { PublicPhoto } from "@/lib/photo-data";

export type PublicAlbum = {
  id: string;
  slug: string;
  title: string;
  description: string;
  photoCount: number;
  coverImage: string;
};

function previewVersion(previewKey: string) {
  return previewKey.split("/").at(-1)?.replace(/\.jpg$/i, "") || "initial";
}

export async function getAlbumAccessStatus(slug: string) {
  const [album] = await getDb().select().from(albums)
    .where(and(eq(albums.slug, slug), eq(albums.published, true))).limit(1);
  if (!album) return null;
  const access = await getAlbumConfig(album.id);
  return { album, mode: access?.mode ?? "public", allowed: await canAccessAlbum(album.id, access) };
}

export async function getPublishedAlbums(): Promise<PublicAlbum[]> {
  try {
    const db = getDb();
    const albumRows = await db
      .select()
      .from(albums)
      .where(eq(albums.published, true))
      .orderBy(asc(albums.sortOrder), desc(albums.createdAt));
    if (!albumRows.length) return [];
    const access = await getAlbumConfigs(albumRows.map(album => album.id));
    const publicAlbums = albumRows.filter(album => !access.has(album.id));
    if (!publicAlbums.length) return [];
    const photoRows = await db
      .select({ id: photos.id, albumId: photos.albumId, previewKey: photos.previewKey })
      .from(photos)
      .where(and(inArray(photos.albumId, publicAlbums.map((album) => album.id)), eq(photos.published, true)))
      .orderBy(asc(photos.sortOrder), desc(photos.createdAt));

    return publicAlbums.flatMap((album) => {
      const albumPhotos = photoRows.filter((photo) => photo.albumId === album.id);
      if (!albumPhotos.length) return [];
      return [{
        id: album.id,
        slug: album.slug,
        title: album.title,
        description: album.description,
        photoCount: albumPhotos.length,
        coverImage: `/api/photos/${albumPhotos[0].id}/preview?pv=${previewVersion(albumPhotos[0].previewKey)}`,
      }];
    });
  } catch {
    return [];
  }
}

export async function getPublishedAlbum(slug: string): Promise<{ album: PublicAlbum; photos: PublicPhoto[] } | null> {
  try {
    const status = await getAlbumAccessStatus(slug);
    if (!status || !status.allowed) return null;
    const db = getDb();
    const { album } = status;
    const rows = await db
      .select({
        id: photos.id,
        title: photos.title,
        category: photos.category,
        priceCents: photos.priceCents,
        previewKey: photos.previewKey,
      })
      .from(photos)
      .where(and(eq(photos.albumId, album.id), eq(photos.published, true)))
      .orderBy(asc(photos.sortOrder), desc(photos.createdAt));

    return {
      album: {
        id: album.id, slug: album.slug, title: album.title, description: album.description,
        photoCount: rows.length,
        coverImage: rows.length ? `/api/photos/${rows[0].id}/preview?pv=${previewVersion(rows[0].previewKey)}` : "",
      },
      photos: rows.map(({ previewKey, ...photo }) => ({
        ...photo, image: `/api/photos/${photo.id}/preview?pv=${previewVersion(previewKey)}`,
      })),
    };
  } catch {
    return null;
  }
}

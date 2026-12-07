import { randomBytes, scryptSync } from "node:crypto";
import { cookies } from "next/headers";
import { eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { siteSettings } from "@/db/schema";
import { isAdmin } from "@/lib/admin-auth";
import { runtime } from "@/lib/runtime";
import { hmac, safeEqual } from "@/lib/security";

export type AlbumAccessMode = "public" | "link" | "password";
export type PrivateAlbumConfig = {
  mode: "link" | "password";
  version: string;
  token?: string;
  salt?: string;
  passwordHash?: string;
};

export function privateAlbumKey(id: string) {
  return `private_album:${id}`;
}

export function createAlbumConfig(mode: "link" | "password", password?: string): PrivateAlbumConfig {
  if (mode === "link") {
    return { mode, version: randomBytes(16).toString("hex"), token: randomBytes(32).toString("base64url") };
  }
  if (!password || password.length < 8 || password.length > 128) {
    throw new Error("La contraseña privada debe tener entre 8 y 128 caracteres.");
  }
  const salt = randomBytes(16).toString("hex");
  return {
    mode,
    version: randomBytes(16).toString("hex"),
    salt,
    passwordHash: scryptSync(password, salt, 64).toString("hex"),
  };
}

function parseConfig(raw: string): PrivateAlbumConfig | null {
  try {
    const config = JSON.parse(raw) as PrivateAlbumConfig;
    if (!config || !/^[a-f0-9]{32}$/.test(config.version)) return null;
    if (config.mode === "link" && typeof config.token === "string" && config.token.length >= 40) return config;
    if (config.mode === "password" && /^[a-f0-9]{32}$/.test(config.salt ?? "") && /^[a-f0-9]{128}$/.test(config.passwordHash ?? "")) return config;
  } catch {
    // Configuración incompleta: no se concede acceso.
  }
  return null;
}

export async function getAlbumConfig(albumId: string): Promise<PrivateAlbumConfig | null> {
  const [row] = await getDb().select({ value: siteSettings.value })
    .from(siteSettings).where(eq(siteSettings.key, privateAlbumKey(albumId))).limit(1);
  if (!row) return null;
  const config = parseConfig(row.value);
  if (!config) throw new Error("La protección del álbum no está configurada correctamente.");
  return config;
}

export async function getAlbumConfigs(albumIds: string[]): Promise<Map<string, PrivateAlbumConfig>> {
  if (!albumIds.length) return new Map();
  const ids = [...new Set(albumIds)];
  const rows = await getDb().select({ key: siteSettings.key, value: siteSettings.value })
    .from(siteSettings).where(inArray(siteSettings.key, ids.map(privateAlbumKey)));
  const configs = new Map<string, PrivateAlbumConfig>();
  for (const row of rows) {
    const config = parseConfig(row.value);
    if (!config) throw new Error("La protección de uno de los álbumes es inválida.");
    configs.set(row.key.slice("private_album:".length), config);
  }
  return configs;
}

export function adminAlbumData<T extends { id: string; slug: string }>(album: T, config?: PrivateAlbumConfig | null) {
  const accessMode: AlbumAccessMode = config?.mode ?? "public";
  return {
    ...album,
    accessMode,
    sharePath: config?.mode === "link"
      ? `/acceso/${encodeURIComponent(album.slug)}/${encodeURIComponent(config.token!)}`
      : config?.mode === "password" ? `/colecciones/${encodeURIComponent(album.slug)}` : null,
  };
}

export function checkLinkToken(config: PrivateAlbumConfig, token: string) {
  return config.mode === "link" && !!config.token && safeEqual(config.token, token);
}

export function checkAlbumPassword(config: PrivateAlbumConfig, password: string) {
  if (config.mode !== "password" || !config.salt || !config.passwordHash || password.length > 128) return false;
  const actual = scryptSync(password, config.salt, 64).toString("hex");
  return safeEqual(config.passwordHash, actual);
}

const SESSION_AGE = 60 * 60 * 24 * 7;
function cookieName(albumId: string) {
  return `gallery_album_${albumId}`;
}
function sessionPayload(albumId: string, version: string, expires: number) {
  return `${albumId}|${version}|${expires}`;
}

export async function albumSessionCookie(albumId: string, config: PrivateAlbumConfig) {
  const { SESSION_SECRET } = runtime();
  if (!SESSION_SECRET) throw new Error("El acceso privado todavía no está configurado.");
  const expires = Math.floor(Date.now() / 1000) + SESSION_AGE;
  const signature = await hmac(sessionPayload(albumId, config.version, expires), SESSION_SECRET);
  return {
    name: cookieName(albumId),
    value: `${config.version}.${expires}.${signature}`,
    options: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax" as const,
      path: "/",
      maxAge: SESSION_AGE,
    },
  };
}

export async function canAccessAlbum(albumId: string, config: PrivateAlbumConfig | null) {
  if (!config) return true;
  if (await isAdmin()) return true;
  const cookie = (await cookies()).get(cookieName(albumId))?.value;
  if (!cookie) return false;
  const [version, expiresRaw, signature] = cookie.split(".");
  const expires = Number(expiresRaw);
  if (!version || !signature || version !== config.version || !Number.isSafeInteger(expires) || expires < Date.now() / 1000) return false;
  const { SESSION_SECRET } = runtime();
  if (!SESSION_SECRET) return false;
  const expected = await hmac(sessionPayload(albumId, version, expires), SESSION_SECRET);
  return safeEqual(expected, signature);
}

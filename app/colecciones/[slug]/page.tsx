import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Images, LockKeyhole } from "lucide-react";
import { AddToCartButton } from "@/components/add-to-cart-button";
import { PrivateAlbumUnlock } from "@/components/private-album-unlock";
import { getAlbumAccessStatus } from "@/lib/album-data";
import { BrandHomeLink } from "@/components/brand-home-link";
import { getPublishedAlbum } from "@/lib/album-data";

export const dynamic = "force-dynamic";

const currency = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0,
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const status = await getAlbumAccessStatus(slug).catch(() => null);
  if (!status) return { title: "Colección | Galería Fotográfica", robots: { index: false, follow: false } };
  if (status.mode !== "public") return {
    title: "Álbum privado | Galería Fotográfica",
    description: "Acceso privado a fotografías de eventos.",
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
  return {
    title: `${status.album.title} | Galería Fotográfica`,
    description: status.album.description || "Fotografías del evento.",
  };
}

export default async function CollectionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await getAlbumAccessStatus(slug).catch(() => null);
  if (!access) notFound();
  if (!access.allowed) {
    return (
      <main className="min-h-screen bg-[#0b0b0b] px-5 pb-20 pt-8 text-[#f2eee7] sm:px-8">
        <header className="mx-auto flex max-w-5xl items-center justify-between border-b border-white/10 pb-7">
          <BrandHomeLink label="Volver a la galería" />
          <Link href="/" className="text-xs text-white/55 transition hover:text-white">Volver al inicio</Link>
        </header>
        <section className="mx-auto mt-20 max-w-xl border border-[#c6a56d]/25 bg-[#111] px-6 py-14 text-center sm:mt-28 sm:px-12">
          <p className="text-[10px] font-bold uppercase tracking-[0.32em] text-[#c6a56d]">Acceso exclusivo</p>
          <h1 className="mt-5 font-serif text-4xl sm:text-5xl">Álbum privado</h1>
          <p className="mx-auto mt-5 max-w-sm text-sm leading-7 text-white/55">
            Este evento no aparece en la galería pública y sus fotos están protegidas.
          </p>
          {access.mode === "password"
            ? <PrivateAlbumUnlock slug={slug} />
            : <p className="mx-auto mt-7 max-w-sm text-sm leading-7 text-white/65">Pedile al fotógrafo el enlace privado de acceso.</p>}
        </section>
      </main>
    );
  }
  const result = await getPublishedAlbum(slug);
  if (!result) notFound();
  const { album, photos } = result;

  return (
    <main className="min-h-screen bg-[#0b0b0b] text-[#f2eee7]">
      <header className="border-b border-white/10 bg-[#0b0b0b]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-20 max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:px-12">
          <BrandHomeLink label="Volver al inicio" />
          <div className="flex items-center gap-5 text-xs text-white/50">
            <Link href="/cuenta" className="flex items-center gap-2 transition-colors hover:text-white"><Images className="size-3.5" /> Mis fotos</Link>
            <Link href="/admin" className="flex items-center gap-2 transition-colors hover:text-white"><LockKeyhole className="size-3.5" /> Fotógrafo</Link>
          </div>
        </div>
      </header>

      <section className="border-b border-white/10 px-5 py-14 sm:px-8 sm:py-20 lg:px-12">
        <div className="mx-auto max-w-[1440px]">
          <Link href="/#eventos" className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#c6a56d] transition hover:text-white"><ArrowLeft className="size-3.5" /> Todos los eventos</Link>
          <div className="mt-10 grid gap-7 lg:grid-cols-[1fr_0.45fr] lg:items-end">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.34em] text-[#c6a56d]">Colección fotográfica</p>
              <h1 className="mt-4 max-w-5xl font-serif text-4xl leading-tight sm:text-6xl lg:text-7xl">{album.title}</h1>
            </div>
            <div className="border-l border-white/15 pl-5 text-sm leading-6 text-white/48">
              {album.description ? <p>{album.description}</p> : null}
              <p className={album.description ? "mt-3" : ""}>{album.photoCount} {album.photoCount === 1 ? "fotografía disponible" : "fotografías disponibles"}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="px-5 py-16 sm:px-8 lg:px-12 lg:py-24">
        <div className="mx-auto max-w-[1440px] columns-1 gap-5 sm:columns-2 lg:columns-3">
          {photos.map((photo, index) => (
            <article key={photo.id} className="group mb-5 inline-block w-full break-inside-avoid overflow-hidden border border-white/10 bg-[#111] align-top">
              <div className="protected-photo overflow-hidden bg-black">
                <img src={photo.image} alt={photo.title} loading={index < 3 ? "eager" : "lazy"} className="h-auto w-full transition duration-700 group-hover:scale-[1.025] group-hover:brightness-90" />
              </div>
              <div className="flex items-end justify-between gap-4 p-5">
                <div className="min-w-0">
                  <p className="text-[9px] font-semibold uppercase tracking-[0.25em] text-[#c6a56d]">{photo.category}</p>
                  <h2 className="mt-2 truncate font-serif text-2xl">{photo.title}</h2>
                  <p className="mt-2 text-sm text-white/55">{currency.format(photo.priceCents / 100)}</p>
                </div>
                <AddToCartButton photo={{ id: photo.id, title: photo.title, price: photo.priceCents / 100, image: photo.image }} />
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

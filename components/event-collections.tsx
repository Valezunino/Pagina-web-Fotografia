"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight, FolderOpen, Search, X } from "lucide-react";
import type { PublicAlbum } from "@/lib/album-data";

const ALBUMS_PER_PAGE = 6;

function normalized(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es-AR");
}

export function EventCollections({ albums }: { albums: PublicAlbum[] }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const headerRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    const search = normalized(query.trim());
    if (!search) return albums;
    return albums.filter((album) => normalized(`${album.title} ${album.description}`).includes(search));
  }, [albums, query]);

  const pageCount = Math.max(1, Math.ceil(results.length / ALBUMS_PER_PAGE));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * ALBUMS_PER_PAGE;
  const displayed = results.slice(start, start + ALBUMS_PER_PAGE);

  function changePage(next: number) {
    if (next < 1 || next > pageCount || next === safePage) return;
    setPage(next);
    headerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function changeSearch(value: string) {
    setQuery(value);
    setPage(1);
  }

  const pages = Array.from({ length: pageCount }, (_, index) => index + 1)
    .filter((number) => number === 1 || number === pageCount || Math.abs(number - safePage) <= 1);

  return (
    <div>
      <div ref={headerRef} className="mb-7 scroll-mt-28 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="relative w-full sm:max-w-md">
          <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-white/45" />
          <input
            type="search"
            aria-label="Buscar una carpeta o evento"
            placeholder="Buscar equipo, partido o evento..."
            value={query}
            onChange={(event) => changeSearch(event.target.value)}
            className="h-12 w-full rounded-none border border-white/15 bg-[#111] pl-11 pr-10 text-sm text-white outline-none transition placeholder:text-white/35 focus:border-[#c6a56d]/70"
          />
          {query ? (
            <button type="button" onClick={() => changeSearch("")} aria-label="Limpiar búsqueda"
              className="absolute right-3 top-1/2 grid size-7 -translate-y-1/2 place-items-center text-white/55 hover:text-white">
              <X className="size-4" />
            </button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-white/45 sm:justify-end">
          <span aria-live="polite">
            {results.length === 0 ? "Sin resultados" : `Mostrando ${start + 1}–${Math.min(start + ALBUMS_PER_PAGE, results.length)} de ${results.length} eventos`}
          </span>
          <a href="#compra" className="font-semibold text-[#d5bb90] transition hover:text-white">Cómo comprar ↓</a>
        </div>
      </div>

      {displayed.length ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {displayed.map((album, index) => (
            <Link key={album.id} href={`/colecciones/${album.slug}`} className="group overflow-hidden border border-white/10 bg-[#111] transition hover:border-[#c6a56d]/45">
              <div className="protected-photo relative aspect-[16/10] overflow-hidden bg-[#161616]">
                <img src={album.coverImage} alt={`Portada de ${album.title}`} loading={index < 3 ? "eager" : "lazy"}
                  className="h-full w-full object-contain transition duration-700 group-hover:scale-[1.035] group-hover:brightness-75" />
                <div className="absolute inset-0 z-10 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                <span className="absolute bottom-4 left-4 z-20 flex items-center gap-2 rounded-full border border-white/15 bg-black/55 px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] text-white/80 backdrop-blur-md">
                  <FolderOpen className="size-3.5 text-[#c6a56d]" /> {album.photoCount} {album.photoCount === 1 ? "foto" : "fotos"}
                </span>
              </div>
              <div className="flex items-start justify-between gap-5 p-5 sm:p-6">
                <div className="min-w-0">
                  <h3 className="font-serif text-2xl leading-tight sm:text-3xl">{album.title}</h3>
                  {album.description ? <p className="mt-2 line-clamp-2 text-sm leading-6 text-white/45">{album.description}</p> : null}
                </div>
                <span className="mt-1 grid size-10 shrink-0 place-items-center rounded-full border border-white/15 text-[#c6a56d] transition group-hover:border-[#c6a56d] group-hover:bg-[#c6a56d] group-hover:text-black">
                  <ArrowUpRight className="size-4" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="grid min-h-48 place-items-center border border-dashed border-white/15 bg-white/[0.015] p-8 text-center">
          <div>
            <Search className="mx-auto size-7 text-[#c6a56d]" />
            <p className="mt-4 font-serif text-2xl">No encontramos ese evento</p>
            <p className="mt-2 text-sm text-white/50">Probá con otro nombre de equipo, categoría o fecha.</p>
            <button type="button" className="mt-4 text-sm font-semibold text-[#d5bb90] underline underline-offset-4" onClick={() => changeSearch("")}>
              Ver todos los eventos
            </button>
          </div>
        </div>
      )}

      {pageCount > 1 ? (
        <nav aria-label="Páginas de eventos" className="mt-9 flex flex-col items-center justify-between gap-5 border-t border-white/10 pt-6 sm:flex-row">
          <span className="text-xs text-white/45">Página {safePage} de {pageCount}</span>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" disabled={safePage === 1} onClick={() => changePage(safePage - 1)}
              className="flex h-10 items-center gap-2 border border-white/20 px-3 text-xs text-white/80 transition hover:border-[#c6a56d] disabled:cursor-not-allowed disabled:opacity-30">
              <ArrowLeft className="size-3.5" /> Anterior
            </button>
            {pages.map((number, index) => (
              <div key={number} className="flex items-center gap-2">
                {index > 0 && number - pages[index - 1] > 1 ? <span aria-hidden="true" className="px-1 text-white/40">…</span> : null}
                <button type="button" aria-label={`Página ${number}`} aria-current={safePage === number ? "page" : undefined}
                  onClick={() => changePage(number)}
                  className={`grid size-10 place-items-center border text-sm transition ${safePage === number ? "border-[#c6a56d] bg-[#c6a56d] font-semibold text-black" : "border-white/20 text-white/65 hover:border-[#c6a56d]"}`}>
                  {number}
                </button>
              </div>
            ))}
            <button type="button" disabled={safePage === pageCount} onClick={() => changePage(safePage + 1)}
              className="flex h-10 items-center gap-2 border border-white/20 px-3 text-xs text-white/80 transition hover:border-[#c6a56d] disabled:cursor-not-allowed disabled:opacity-30">
              Siguiente <ArrowRight className="size-3.5" />
            </button>
          </div>
        </nav>
      ) : null}
    </div>
  );
}

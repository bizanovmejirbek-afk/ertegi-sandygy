"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PeopleFilter } from "@/components/PeopleFilter";
import { TaleCover } from "@/components/TaleCover";
import { PEOPLES } from "@/content/peoples";
import type { People } from "@/content/schema";
import type { TaleSummary } from "@/lib/content";

/**
 * The catalog with its people filter. The page itself is static: the filter reads `?halyq=`
 * on the client. Before hydration (and without JS) every tale is shown; the chips stay plain links.
 */
export function Catalog({ tales }: { tales: TaleSummary[] }) {
  return (
    <Suspense fallback={<CatalogView tales={tales} active={null} />}>
      <FilteredCatalog tales={tales} />
    </Suspense>
  );
}

function FilteredCatalog({ tales }: { tales: TaleSummary[] }) {
  const value = useSearchParams().get("halyq");
  // Unknown values are ignored: show everything.
  const active = PEOPLES.find((p) => p === value) ?? null;
  return <CatalogView tales={tales} active={active} />;
}

export function CatalogView({ tales, active }: { tales: TaleSummary[]; active: People | null }) {
  const shown = active ? tales.filter((t) => t.people === active) : tales;
  return (
    <>
      <PeopleFilter active={active} />
      <h2 id="ertegiler-title" className="mt-7 mb-4 font-tale text-[26px] font-bold">
        Ертегілер
      </h2>
      {shown.length > 0 ? (
        <ul
          aria-labelledby="ertegiler-title"
          className="m-0 grid list-none grid-cols-2 gap-4 p-0 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4"
        >
          {shown.map((t, i) => (
            <li key={t.slug} className={i === 0 ? "col-span-2" : undefined}>
              {/* Lazy: the 3D hero is above the catalog, so covers must not compete with its poster. */}
              <TaleCover tale={t} feature={i === 0} index={i} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">{active ? "Бұл халықтың ертегілері әзірге жоқ." : "Ертегілер әзірге жоқ."}</p>
      )}
    </>
  );
}

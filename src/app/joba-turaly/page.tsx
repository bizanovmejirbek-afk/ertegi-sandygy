import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PeopleSymbol } from "@/components/PeopleSymbol";
import { PEOPLES, PEOPLE_INFO } from "@/content/peoples";

const COLOR_NAMES = { kz: "көгілдір", uz: "лажуард көк", tt: "жасыл", kg: "қызыл" } as const;

export const metadata: Metadata = {
  title: "Жоба туралы — Ертегі сандығы",
  description: "«Ертегі сандығы» жобасы туралы: 5–6-сынып оқушыларына қазақ тілін төрт түркі халқының ертегілері арқылы оқыту әдістемесі.",
  alternates: { canonical: "/joba-turaly" },
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-9">
      <h2 className="m-0 mb-3 font-tale text-[26px] font-bold text-ink">{title}</h2>
      <div className="flex flex-col gap-3 text-[18px] leading-relaxed text-ink">{children}</div>
    </section>
  );
}

function Goal({ n, title, main, children }: { n: number; title: string; main?: boolean; children: ReactNode }) {
  return (
    <div className="flex items-start gap-4 rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] bg-card p-4">
      <span
        aria-hidden="true"
        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[4px] border-2 border-ink bg-gold-soft font-tale text-[22px] font-bold text-ink"
      >
        {n}
      </span>
      <div>
        <p className="m-0 font-bold">
          {`№${n} ${title}`}
          {main && <span className="ml-2 rounded-[3px] border-[1.5px] border-ink bg-kz-soft px-2 py-0.5 text-[14px] font-extrabold text-ink">негізгі</span>}
        </p>
        <p className="m-0 mt-1">{children}</p>
      </div>
    </div>
  );
}

/** «Жоба туралы»: what the site is for, for teachers, the jury and parents. Static. */
export default function JobaTuralyPage() {
  return (
    <main className="mx-auto w-full max-w-[720px] px-5 pb-20 font-ui">
      <h1 className="mt-4 mb-2 font-tale text-[34px] font-bold text-ink">Жоба туралы</h1>
      <p className="m-0 text-[18px] text-muted">«Ертегі сандығы» — төрт түркі халқының ертегілерін салыстыра оқитын сайт.</p>

      <Section title="Жоба не туралы">
        <p className="m-0">
          Бұл сайт — «Қазіргі таңда мектеп оқушыларына қазақ тілін үйретудің тиімді жолдары» атты ғылыми жобаның өнімі.
          Ол 5–6 сынып оқушыларына (9–12 жас) және олардың мұғалімдеріне арналған.
        </p>
      </Section>

      <Section title="Әдістеме">
        <p className="m-0">
          Бала қазақ, өзбек, татар және қырғыз халықтарының ертегілерін оқиды. Оқып отырып, сөздерді, тіркестерді,
          мақалдарды және грамматикалық формаларды қазақшамен салыстырады: қай сөз ұқсас, қайсысы басқаша.
        </p>
        <p className="m-0">
          Команданың болжамы: салыстырып оқу жай түсіндіруден қызықтырақ, ал осылай үйренген нәрсе есте ұзақ қалады.
        </p>
      </Section>

      <Section title="Қалай тексеріледі">
        <p className="m-0">
          Сайттың ішінде «алдын» және «соңынан» тесті бар. Оқушы ертегілерді оқымас бұрын бір тест тапсырады, ал біраз
          уақыт оқығаннан кейін тағы бір тест тапсырады. Мұғалім нәтиженің қаншалықты өскенін көреді, ал бұл дерек
          ғылыми жобада эксперимент нәтижесі ретінде қолданылады.
        </p>
      </Section>

      <Section title="Ерекшелігі">
        <p className="m-0">
          Біз әлемдегі балаларға арналған оқу сайттары мен қосымшаларын зерттедік. Түркі халықтарының ертегілерін
          балаларға салыстыра оқытатын сайт табылмады.
        </p>
      </Section>

      <Section title="БҰҰ тұрақты даму мақсаттары">
        <Goal n={4} title="Сапалы білім" main>
          Сайт балаларға қазақ тілін қызықты әрі тиімді жолмен үйренуге көмектеседі, ал мұғалімге оқушылардың нәтижесін
          көрсетеді.
        </Goal>
        <Goal n={8} title="Лайықты жұмыс және экономикалық өсу">
          Бірнеше түркі тілін түсіну және цифрлық құралдармен жұмыс істей білу — болашақта балаларға қажет дағдылар.
        </Goal>
      </Section>

      <Section title="ЖИ қалай қолданылды">
        <p className="m-0">Ертегілердің мұқабалары мен «Біліп ал» суреттерін Gemini жасанды интеллектісі салды.</p>
        <p className="m-0">
          Ертегілердің мазмұнын, сөздікті және аудармаларды Claude жасанды интеллектісі дайындады, ал команда оларды
          тексерді.
        </p>
        <p className="m-0">
          «Ақылды үкі» де Claude арқылы жұмыс істейді: ол баланың ертегіні өз сөзімен айтқан мәтініне жауап береді,
          бірақ ол мәтінді сақтамайды.
        </p>
      </Section>

      <Section title="Төрт халық">
        <p className="m-0">Сайтта төрт халық бірдей орын алады. Ту қолданылмайды, әр халықтың өз белгісі бар.</p>
        <table className="w-full border-collapse text-left text-[16px] sm:text-[17px]">
          <thead>
            <tr className="border-b-2 border-gold/50">
              <th scope="col" className="py-2 pr-2 sm:pr-3">Халық</th>
              <th scope="col" className="py-2 pr-2 sm:pr-3">Жануар</th>
              <th scope="col" className="py-2 pr-2 sm:pr-3">Ою</th>
              <th scope="col" className="py-2">Түс</th>
            </tr>
          </thead>
          <tbody>
            {PEOPLES.map((p) => {
              const info = PEOPLE_INFO[p];
              return (
                <tr key={p} className="border-b border-paper-2">
                  <td className="py-2 pr-2 sm:pr-3 font-bold">{info.nameKk}</td>
                  <td className="py-2 pr-2 sm:pr-3">{info.animalKk}</td>
                  <td className="py-2 pr-2 sm:pr-3">{info.ornamentKk}</td>
                  <td className="py-2">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span aria-hidden="true" className="contents">
                        <PeopleSymbol people={p} size={32} />
                      </span>
                      {COLOR_NAMES[p]}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Section>
    </main>
  );
}

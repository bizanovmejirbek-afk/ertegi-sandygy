import type { People } from "./schema";

export const PEOPLES: readonly People[] = ["kz", "uz", "tt", "kg"];

export const PEOPLE_INFO: Record<
  People,
  { nameKk: string; color: string; animalKk: string; ornamentKk: string }
> = {
  kz: { nameKk: "Қазақ", color: "#2A7F86", animalKk: "Бүркіт", ornamentKk: "Қошқар мүйіз" },
  uz: { nameKk: "Өзбек", color: "#2F4D8C", animalKk: "Хумо құсы", ornamentKk: "Анар мен ислими" },
  tt: { nameKk: "Татар", color: "#4E7A3A", animalKk: "Ақ барс", ornamentKk: "Қызғалдақ кестесі" },
  kg: { nameKk: "Қырғыз", color: "#B23A2B", animalKk: "Ақ шумқар", ornamentKk: "Түндүк" },
};

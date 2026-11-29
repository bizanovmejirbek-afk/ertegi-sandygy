import "server-only";
import { notFound } from "next/navigation";
import { serverEnv } from "@/lib/env";
import { getStore } from "@/synyp/get-store";
import type { ClassRow } from "@/synyp/store";
import { requireTeacher } from "@/synyp/teacher";

/**
 * The signed-in teacher's class with its students (id and number only, never the hashes),
 * null when the class section is not connected. Another teacher's or an unknown class is a 404.
 */
export async function loadOwnClass(
  classId: string,
): Promise<{ cls: ClassRow; students: { id: string; number: number }[] } | null> {
  const store = serverEnv() ? getStore() : null;
  if (!store) return null;
  const teacher = await requireTeacher();
  const cls = await store.classById(classId);
  if (!cls || cls.teacherId !== teacher.id) notFound();
  const students = (await store.studentsOf(cls.id)).map((s) => ({ id: s.id, number: s.number }));
  return { cls, students };
}

import type { ClassRow, StudentRow, Store } from "./store";

export type MemorySeed = { classes: ClassRow[]; students: StudentRow[] };

export function createMemoryStore(seed?: MemorySeed): Store {
  const teachers = new Map<string, string>();
  const classes = new Map<string, ClassRow>();
  const students = new Map<string, StudentRow>();
  const failures = new Map<string, Date[]>();
  const hits = new Map<string, Date[]>();

  for (const c of seed?.classes ?? []) classes.set(c.id, { ...c });
  for (const s of seed?.students ?? []) students.set(s.id, { ...s });

  const copyClass = (c: ClassRow | undefined): ClassRow | null => (c ? { ...c } : null);
  const copyStudent = (s: StudentRow | undefined): StudentRow | null => (s ? { ...s } : null);

  return {
    async upsertTeacher(id, email) {
      teachers.set(id, email);
    },
    async teacherById(id) {
      const email = teachers.get(id);
      return email === undefined ? null : { id, email };
    },
    async insertClass(c, rows) {
      for (const existing of classes.values()) {
        if (existing.code === c.code) throw new Error("classes: duplicate code");
      }
      const row: ClassRow = { ...c, id: crypto.randomUUID(), sessionVersion: 1 };
      classes.set(row.id, row);
      for (const s of rows) {
        const id = crypto.randomUUID();
        students.set(id, { id, classId: row.id, number: s.number, secretHash: s.secretHash });
      }
      return { ...row };
    },
    async classByCode(code) {
      for (const c of classes.values()) if (c.code === code) return { ...c };
      return null;
    },
    async classById(id) {
      return copyClass(classes.get(id));
    },
    async classesOf(teacherId) {
      return [...classes.values()].filter((c) => c.teacherId === teacherId).map((c) => ({ ...c }));
    },
    async codeTaken(code) {
      for (const c of classes.values()) if (c.code === code) return true;
      return false;
    },
    async studentsOf(classId) {
      return [...students.values()]
        .filter((s) => s.classId === classId)
        .sort((a, b) => a.number - b.number)
        .map((s) => ({ ...s }));
    },
    async studentById(id) {
      return copyStudent(students.get(id));
    },
    async setSecretHash(studentId, hash) {
      const s = students.get(studentId);
      if (!s) throw new Error("not found");
      s.secretHash = hash;
    },
    async bumpSessionVersion(classId) {
      const c = classes.get(classId);
      if (!c) throw new Error("not found");
      c.sessionVersion += 1;
      return c.sessionVersion;
    },
    async addFailure(studentId, at) {
      failures.set(studentId, [...(failures.get(studentId) ?? []), new Date(at)]);
    },
    async failuresSince(studentId, since) {
      return (failures.get(studentId) ?? []).filter((d) => d >= since).length;
    },
    async clearFailures(studentId) {
      failures.delete(studentId);
    },
    async hit(key, at) {
      hits.set(key, [...(hits.get(key) ?? []), new Date(at)]);
    },
    async hitsSince(key, since) {
      return (hits.get(key) ?? []).filter((d) => d >= since).length;
    },
  };
}

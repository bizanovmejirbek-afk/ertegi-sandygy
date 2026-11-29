// Storage interface for classes and students. Implemented in memory (tests, e2e)
// and on Supabase (server only).

export type ClassRow = {
  id: string;
  teacherId: string;
  code: string;
  name: string;
  studentCount: number;
  sessionVersion: number;
};

export type StudentRow = {
  id: string;
  classId: string;
  number: number;
  secretHash: string;
};

/**
 * Store contract (both implementations follow it):
 * - insertClass throws on a duplicate class code (callers need not retry); it is all-or-nothing:
 *   if the students cannot be stored, the class is not stored either.
 * - setSecretHash and bumpSessionVersion throw Error("not found") for an unknown id.
 * - studentsOf is ordered by number ascending; classesOf by creation order.
 * - failuresSince counts failures with at >= since.
 * - hitsSince counts hits under a key with at >= since (rate limiting).
 * - classByCode, classById, studentById and teacherById return null when nothing matches.
 * - A teachers row exists only for invited teachers (inviteTeacher) and for ADMIN_EMAILS users.
 */
export interface Store {
  upsertTeacher(id: string, email: string): Promise<void>;
  teacherById(id: string): Promise<{ id: string; email: string } | null>;
  insertClass(
    c: Omit<ClassRow, "id" | "sessionVersion">,
    students: { number: number; secretHash: string }[],
  ): Promise<ClassRow>;
  classByCode(code: string): Promise<ClassRow | null>;
  classById(id: string): Promise<ClassRow | null>;
  classesOf(teacherId: string): Promise<ClassRow[]>;
  codeTaken(code: string): Promise<boolean>;
  studentsOf(classId: string): Promise<StudentRow[]>;
  studentById(id: string): Promise<StudentRow | null>;
  setSecretHash(studentId: string, hash: string): Promise<void>;
  bumpSessionVersion(classId: string): Promise<number>;
  addFailure(studentId: string, at: Date): Promise<void>;
  failuresSince(studentId: string, since: Date): Promise<number>;
  clearFailures(studentId: string): Promise<void>;
  hit(key: string, at: Date): Promise<void>;
  hitsSince(key: string, since: Date): Promise<number>;
}

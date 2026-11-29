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

export interface Store {
  upsertTeacher(id: string, email: string): Promise<void>;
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
}

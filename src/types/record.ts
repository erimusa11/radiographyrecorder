/**
 * How a visit came about: with a doctor's referral ("Me rekomandim"), without one ("Pa rekomandim") or against an invoice
 * ("Me faturë"). These keys are what is stored, so the words on the screen can change without touching saved records.
 */
export const VISIT_TYPES = ['referral', 'noReferral', 'invoice'] as const;
export type VisitType = (typeof VISIT_TYPES)[number];

export const isVisitType = (value: unknown): value is VisitType => typeof value === 'string' && (VISIT_TYPES as readonly string[]).includes(value);

/** What a person types into the record form. */
export interface RecordFields {
  fullName: string;
  idNumber: string;
  residence: string;
  age: number;
  referringDoctor: string;
  examType: string;
  filmType: string;
  /** Chosen for every new record. Records saved before this existed have none, and the reports list them as "Pa caktuar". */
  visitType?: VisitType;
}

/** A saved record. All times are milliseconds since 1970. */
export interface PatientRecord extends RecordFields {
  id: string;
  /** When the exam was done: set once, at the moment the record is first saved. Reports are built on this. */
  examAt: number;
  createdAt: number;
  updatedAt: number;
}

/** The values offered by the "type or choose" fields. */
export interface RecordOptions {
  examTypes: string[];
  filmTypes: string[];
  /** The referring doctors seen so far, so the same doctor is always written the same way (the reports count by it). */
  doctors: string[];
}

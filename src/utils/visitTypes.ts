import { strings } from '@/constants/strings';
import { isVisitType, type PatientRecord, VISIT_TYPES, type VisitType } from '@/types/record';

/** The words for one category: "Me rekomandim", "Pa rekomandim" or "Me faturë". */
export const visitName = (type: VisitType): string => strings.visitTypes[type];

/** The three choices with their words, in the order they are offered on the form and the filter. */
export const VISIT_OPTIONS: readonly { key: VisitType; label: string }[] = VISIT_TYPES.map((key) => ({ key, label: visitName(key) }));

/** The category of a record, or undefined for one saved before the category existed. */
export const visitOf = (record: Pick<PatientRecord, 'visitType'>): VisitType | undefined => (isVisitType(record.visitType) ? record.visitType : undefined);

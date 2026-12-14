/** Field forms and checklists: declare once, render on web and mobile, validate and score the same way. */

export type FieldType =
  | 'text'
  | 'longText'
  | 'number'
  | 'choice'
  | 'multiChoice'
  | 'yesNo'
  | 'date'
  | 'photo'
  | 'location'
  | 'signature';

export interface FormField {
  id: string;
  type: FieldType;
  label: { ar: string; en: string };
  help?: { ar: string; en: string } | undefined;
  required?: boolean | undefined;
  options?: readonly { value: string; label: { ar: string; en: string } }[] | undefined;
  min?: number | undefined;
  max?: number | undefined;
  /** Show only when another field has this value. */
  showIf?: { field: string; equals: unknown } | undefined;
  /** Checklist weight: a `yesNo` answered "yes" earns it. */
  weight?: number | undefined;
  /** For `photo`: how many are required. */
  minPhotos?: number | undefined;
}

export interface FormDef {
  id: string;
  version: number;
  title: { ar: string; en: string };
  sections: readonly { id: string; title: { ar: string; en: string }; fields: readonly FormField[] }[];
}

export interface FieldError {
  field: string;
  message: string;
  params?: Record<string, number> | undefined;
}

export function fieldsOf(form: FormDef): FormField[] {
  return form.sections.flatMap((s) => s.fields);
}

export function isVisible(field: FormField, answers: Record<string, unknown>): boolean {
  return !field.showIf || answers[field.showIf.field] === field.showIf.equals;
}

const empty = (v: unknown): boolean =>
  v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

export function validateAnswers(form: FormDef, answers: Record<string, unknown>): FieldError[] {
  const errors: FieldError[] = [];
  for (const f of fieldsOf(form)) {
    if (!isVisible(f, answers)) continue;
    const v = answers[f.id];
    if (empty(v)) {
      if (f.required) errors.push({ field: f.id, message: 'validation.required' });
      continue;
    }
    const allowed = f.options?.map((o) => o.value) ?? [];
    switch (f.type) {
      case 'number':
        if (typeof v !== 'number' || !Number.isFinite(v))
          errors.push({ field: f.id, message: 'validation.invalidType' });
        else if (f.min !== undefined && v < f.min)
          errors.push({ field: f.id, message: 'validation.tooSmall', params: { min: f.min } });
        else if (f.max !== undefined && v > f.max)
          errors.push({ field: f.id, message: 'validation.tooBig', params: { max: f.max } });
        break;
      case 'choice':
        if (!allowed.includes(v as string)) errors.push({ field: f.id, message: 'validation.invalidValue' });
        break;
      case 'multiChoice':
        if (!Array.isArray(v) || v.some((x) => !allowed.includes(x as string)))
          errors.push({ field: f.id, message: 'validation.invalidValue' });
        break;
      case 'yesNo':
        if (typeof v !== 'boolean') errors.push({ field: f.id, message: 'validation.invalidType' });
        break;
      case 'photo':
        if (!Array.isArray(v) || v.length < (f.minPhotos ?? 1))
          errors.push({ field: f.id, message: 'validation.tooSmall', params: { min: f.minPhotos ?? 1 } });
        break;
      case 'location':
        if (typeof v !== 'object' || v === null || !('lat' in v) || !('lng' in v))
          errors.push({ field: f.id, message: 'validation.invalidType' });
        break;
      default:
        if (typeof v !== 'string') errors.push({ field: f.id, message: 'validation.invalidType' });
    }
  }
  return errors;
}

/** Checklist score: earned weight of visible weighted yes/no fields, as a percentage. */
export function checklistScore(
  form: FormDef,
  answers: Record<string, unknown>,
): { earned: number; possible: number; percent: number } {
  let earned = 0;
  let possible = 0;
  for (const f of fieldsOf(form)) {
    if (f.type !== 'yesNo' || !f.weight || !isVisible(f, answers)) continue;
    possible += f.weight;
    if (answers[f.id] === true) earned += f.weight;
  }
  return { earned, possible, percent: possible ? Math.round((earned / possible) * 100) : 0 };
}

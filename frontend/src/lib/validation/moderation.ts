// Form schema for the shared Report dialog (frontend.md §7). UX only: the backend validates again (GEN-13).
import { z } from 'zod';
import { codePointLength } from './blog';

/** Matches CreateReportDto's @MaxLength(500) on trimmed reason, counted in Unicode code points. */
export const REPORT_REASON_MAX = 500;

export const reportSchema = z.object({
  reason: z
    .string()
    .transform((value) => value.trim())
    .refine((value) => codePointLength(value) >= 1, {
      message: 'Enter a reason for reporting.',
    })
    .refine((value) => codePointLength(value) <= REPORT_REASON_MAX, {
      message: `Reason must be ${REPORT_REASON_MAX} characters or fewer.`,
    }),
});

export type ReportFormInput = z.input<typeof reportSchema>;
export type ReportFormValues = z.output<typeof reportSchema>;

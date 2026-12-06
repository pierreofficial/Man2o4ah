import { z } from 'zod';
import { codePointLength } from './blog';

export const COMMENT_BODY_MAX = 500;

export const commentSchema = z.object({
  body: z
    .string()
    .transform((value) => value.trim())
    .refine((value) => codePointLength(value) >= 1, {
      message: 'Enter a comment.',
    })
    .refine((value) => codePointLength(value) <= COMMENT_BODY_MAX, {
      message: `Comment must be ${COMMENT_BODY_MAX} characters or fewer.`,
    }),
});

export type CommentFormInput = z.input<typeof commentSchema>;
export type CommentFormValues = z.output<typeof commentSchema>;

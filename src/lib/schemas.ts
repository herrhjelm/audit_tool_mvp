import { z } from "zod";

export const AuditOutputSchema = z.object({
  category_slide: z.object({
    messaging_norms: z.array(z.string()).length(3),
    offer_norms: z.array(z.string()).length(3),
    expression_norms: z.array(z.string()).length(3),
    homogeneity_statements: z.array(z.string()).length(3)
  }),
  client_vs_category_slide: z.object({
    match: z.array(z.string()).length(3),
    deviate: z.array(z.string()).length(3),
    unclear: z.array(z.string()).length(3)
  }),
  implications_slide: z.object({
    brand_development: z.array(z.string()).min(3).max(5),
    design_development: z.array(z.string()).min(3).max(5)
  })
});

export type AuditOutput = z.infer<typeof AuditOutputSchema>;

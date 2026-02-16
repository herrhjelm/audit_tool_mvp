export function buildAuditPrompt(input: {
  clientBrandName: string;
  brands: Array<{
    name: string;
    role: "client" | "competitor";
    tag: "direct" | "peer" | "attention" | "best_in_class";
    websiteText?: string;
    socialLinks: string[];
    facts: {
      what_they_claim: string;
      proof_signals: string;
      primary_cta: string;
      design_signals: string;
    };
  }>;
}) {
  const brandsBlock = input.brands
    .map((b) => {
      const website = b.websiteText
        ? `Website text excerpt:
${b.websiteText}
`
        : `(No website text included)
`;

      const socials = b.socialLinks.length
        ? b.socialLinks.map((s) => `- ${s}`).join("\n")
        : "(No social links included)";

      return `=== BRAND: ${b.name} ===
Role: ${b.role}
Peer tag: ${b.tag}

Editable brand facts (may be corrected by humans):
- What they claim: ${b.facts.what_they_claim || "(blank)"}
- Proof signals: ${b.facts.proof_signals || "(blank)"}
- Primary CTA: ${b.facts.primary_cta || "(blank)"}
- Design signals: ${b.facts.design_signals || "(blank)"}

Sources:
${website}
Social links:
${socials}
`;
    })
    .join("\n\n");

  return `You are a senior B2B brand strategist. Your job is to analyze category homogeneity and norms across a set of brands, then compare the CLIENT brand to those norms.

Write concise slide-ready output. Do NOT create any scores or indexes. Do NOT propose opportunity routes (v2). Keep it crisp.

STRICT OUTPUT RULES:
- Norms: exactly 3 bullets per plane (messaging/offer/expression).
- Each norm bullet must end with: (seen in: Brand A, Brand B, Brand C) using real brand names from the input.
- Homogeneity statements: exactly 3 short sentences, one per plane: Messaging..., Offer..., Expression...
- Client vs category: exactly 3 bullets each for match/deviate/unclear. Each bullet max ~15 words.
- Implications: 3–5 bullets each for brand development and design development. Each bullet should be a consequence of the observed norms (not random ideas).
- If evidence is weak because sources are missing, say so briefly in an "unclear" bullet rather than hallucinating.

CLIENT BRAND NAME: ${input.clientBrandName}

INPUT BRANDS & SOURCES:
${brandsBlock}
`;
}

# Consultation and notebook branding refresh

Generated on 2026-12-07 with the built-in image-generation tool using the imagegen skill. All people remain fictional. These are illustrative scenes, not photographs of Here to Help employees, customers or actual reference projects. Branding on a fictional laptop does not imply an endorsement by a named reference organisation.

The brand reference for every call was `public/favicon/apple-touch-icon.png`, showing the existing teal horizontal rounded link with a golden-yellow centre bar. The source vector remains `public/logos/logo-heretohelp-icon.svg`; no logo files were changed.

## New consultation image

Output: `consulting-v2-{600,1200,1536}.webp` and `social/consulting-v2.jpg`. Original generated PNG: `exec-5c0b4d1b-366a-4703-8987-ce13c55dd51b.png` in the Codex generated-images directory. Inputs: `collaboration-1536.webp` as a style/room reference only, plus the brand reference above.

Prompt:

> Use case: photorealistic-natural. Create one NEW landscape 3:2 editorial consultation photograph, 1536x1024, to replace an artificial-looking workshop image on the Swiss Here to Help consulting website. Image 1 is a STYLE AND ROOM reference only: preserve its warm natural window light, lived-in wood, teal shelving, plants, gentle coral/yellow accents and approachable Swiss small-office atmosphere. Do not reuse its four-person composition. Image 2 is the EXACT Here to Help ICON reference: teal green horizontal rounded chain-link loop with white interior and a short rounded golden-yellow horizontal bar inside. Use that icon faithfully as a small tasteful printed emblem centered on the visible laptop lid, perspective-correct, without white square backing, no tape, no obscured manufacturer logo, no invented wordmark. Scene: two fictional ordinary white European adults, a woman about 50 with naturally greying light brown hair and a man about 40 with short brown hair, casually dressed, sit at adjacent sides of a wooden worktable quietly reviewing one sheet of paper and an open laptop. They are concentrating on the same practical task, one makes a small pointing gesture and the other listens, relaxed candid expressions, subtle smiles rather than stock-photo grins, neither looks at camera. One mug, pen, modest notebook, only a few useful objects, not arranged rainbow sticky notes. Keep a little lived-in imperfection. Photographic skin texture and plausible hands, soft depth of field, natural asymmetric framing. Faces, paper and laptop remain inside central 80 percent so both horizontal and mobile card crops work. No fake collaboration pantomime, no staged semicircle of people, no excessive gesturing. Do not add Swiss flags or stereotypes. All people are fictional, no personal data or legible screen text. Output just the single finished photograph.

## Existing scenes with branded notebook lids

Four separate edit calls used the corresponding original `*-1536.webp` as image 1 and the brand reference as image 2. The following template was instantiated with the source stem in place of `{stem}`:

> Use case: precise-object-edit. Image 1 is the EDIT TARGET ({stem}); image 2 is the exact Here to Help brand ICON reference. Change ONLY the visible external laptop lid: put a small tasteful perspective-correct Here to Help emblem at the physical center of that lid, replacing any blank manufacturer-logo area or obscuring patch with the actual brand mark. Exact mark: a teal green horizontal rounded chain-link loop, white interior, with a short rounded golden-yellow bar in its center. Reproduce image 2's symbol accurately without its white square background. It should look like a discreet professionally printed device emblem, naturally matching the lid perspective, surface texture and warm light. No tape, no blank rectangle, no manufacturer logo, no added text or wordmark. Absolutely preserve the original scene, people, faces, expressions, clothing, room, furniture, objects, lighting, colors, framing, laptop geometry and composition. Do not change identities or add people. Do not decorate router or other objects. Only the laptop lid branding changes. Keep the original landscape 3:2 composition at 1536x1024. Output one finished edited image.

| Source stem              | Output stem                      | Original generated PNG                        |
| ------------------------ | -------------------------------- | --------------------------------------------- |
| family                   | family-branded                   | exec-f03c5fd2-851f-4d3e-9235-b9da2cb396d8.png |
| support                  | support-branded                  | exec-9cb880e3-d074-4d57-a6d8-1bd35b68ec4b.png |
| reference-sailing        | reference-sailing-branded        | exec-7ed39c1f-6863-4a7e-8494-66e683ff1c2b.png |
| reference-communications | reference-communications-branded | exec-2e8470c9-1fcb-49b1-a4ec-95b76c8f0a1a.png |

Selected output stems have 600-, 1200- and 1536-pixel WebP variants and a 1200 × 630 JPEG in `social/`. Rejected branded exports for family, support and sailing are excluded; their original generated PNGs remain in the Codex generated-images directory. Exports use resampling, compression and social-card cropping only; the semantic edits were made by the image-generation tool. Original website assets remain unchanged for comparison.

## Placement

- Home and Services: the new consultation image, once per page.
- About: the original supportive conversation without the added notebook icon.
- Working approach: the communications/workspace motif with branded notebook.
- Shared participation section: the existing cafe conversation on About and Working Approach; the branded communications workspace on Home and Projects, where the cafe scene already appears on a project card. This removes within-page image duplication.
- Family Butler and sailing references: their original scenes without the added icon. Communications references: the branded variant.

German and English image metadata retain AI disclosures. Social metadata resolves the configured image filename, including the new branded variants.

## Selected reversions

On 2026-12-07, the project owner rejected the added notebook icons in the support conversation (`exec-9cb880e3-d074-4d57-a6d8-1bd35b68ec4b.png`) and sailing scene (`exec-7ed39c1f-6863-4a7e-8494-66e683ff1c2b.png`). German and English metadata point back to the original `support` and `reference-sailing` assets. Social metadata follows those same original filenames. The owner also rejected the family branding (`exec-f03c5fd2-851f-4d3e-9235-b9da2cb396d8.png`); both languages again use the original `family` asset and its original crop position. The new consultation image and communications branding remain selected. The original generation record above is retained as history.

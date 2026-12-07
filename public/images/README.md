# Editorial photography

## Current consultation and branding refresh

On 2026-12-07, the built-in image-generation tool produced a more natural two-person consultation scene and branded-laptop variants of the family, support, sailing and communications scenes. The original warm palette, rooms and lighting are retained. Current refreshed assets use the `consulting-v2` and `reference-communications-branded` stems. Each has local 600/1200/1536 WebP variants and a social JPEG. At the project owner’s request, the support conversation, sailing and family scenes use their original `support`, `reference-sailing` and `family` assets without the added notebook icon; the rejected branded exports are excluded from the website; their generation history remains documented. Original assets remain for comparison; the `collaboration` content ID now points to `consulting-v2`. The icon follows the existing Here to Help brand reference. Full prompts, source/output mappings and placement notes are in [refresh-prompts.md](refresh-prompts.md).

The new consultation scene is used on Home and Services. About uses the supportive conversation, Working Approach uses the communications workspace, and participation sections use the cafe scene or communications workspace according to images already on the page. This avoids repeating a project-card image or header image within a page. All scenes remain explicitly AI-generated illustrations, with no claim of real employees, customers or reference participants.

These are AI-generated illustrative scenes created for Here to Help, not photographs of actual employees, service users, testimonials or operational projects. The website discloses this in its footer and image alternative text.

- `family`: a family sharing an unhurried breakfast, for Family Butler and the home hero.
- `connection`: adults connecting at a neighbourhood cafe, for Meet for Real.
- `support`: an empathetic conversation around notes, for Safe Steps.
- `collaboration`: a group listening and developing ideas together, for the working process, about and participation sections.

Generated with the built-in image-generation tool on 2026-10-08. Local WebP variants at 600, 1200 and 1536 pixels preserve each composition. The original PNGs remain in the Codex generated-images directory; the website depends only on the assets here.

Descriptions, filename stems and object positions are configured in `src/locales/{de,en}/images.json`; projects select their image in each language's `projects.json`. To substitute an image, supply the three matching WebP sizes and update the metadata in both languages. Preserve accurate attribution if using licensed photographs later.

## Reference image worlds

Generated with the built-in image-generation tool on 2026-10-09. These illustrative scenes are explicitly labelled on each reference card in German and English; they do not document the actual projects or named organisations. The local deliverables are `reference-{sailing,communications,adoption,fashion}-{600,1200,1536}.webp`. Reference-to-image and logo assignments are editable in `src/locales/{de,en}/references.json`. Full prompts are recorded in `reference-prompts.md`.

Original organisation logos are saved unchanged in `logos/`; their official pages, original asset URLs and retrieval date are recorded in `logos/sources.json`. The project owner confirmed that Sirius has no organisation logo; its reference uses the Lucide PawPrint icon as requested. The accessible label identifies it as a symbol. No generated logos substitute for an organisation's original logo.

## Dedicated project images

Generated with the built-in image-generation tool on 2026-10-12, using `family-1200.webp` as a style reference. Prompts are recorded in `project-prompts.md`.

- `project-stammbeiz`: an illustrative virtual bar gathering at home for the historical stammbeiz.li project. The screen is a fictional illustration, not documentation of the actual SpatialChat interface.
- `project-digital-media-parenting`: a father and daughter discussing a tablet for the Digital Media & Parenting project idea.

Both scenes use fictional people and do not depict actual participants or demonstrate currently available services. The site uses local WebP variants at 600, 1200 and 1536 pixels, with AI disclosure in both language versions of the alternative text.

## Social sharing exports

The files in `social/` are 1200 × 630 JPEG crops of the existing AI-generated editorial WebP images, exported on 2026-10-12 for social-card compatibility. No new scenes or real participants are depicted. They retain the provenance of their corresponding filename stems above. Titles, descriptions and AI image disclosures are supplied by page metadata; the JPEG files contain no added text or branding.

# Here to Help

## Vereinsstatuten und Agentenleitplanken

Der Entwurf Version 0.2 präzisiert marktgerechte und angemessene Vergütung für Projektarbeit, freiwillige Mitarbeit, Sponsoring und Fördergelder. Ertragsüberschüsse dürfen zweckdienliche Förderprojekte und Vorhaben im Aufbau quersubventionieren. Der Vorstand entscheidet innerhalb von Budget und Zweckbindungen; Mittelübertragungen werden nachvollziehbar dokumentiert. Das Vergütungsziel ersetzt keine individuellen Verträge. Die ordentliche Vorstandstätigkeit bleibt ehrenamtlich.

Die vorerst nur deutschen Statuten sind über den Footer unter `/statuten/` erreichbar. Sitz ist Ebikon (LU); vorgesehen sind eine einheitliche beitragsfreie Mitgliedschaft und ein Vorstand mit zwei bis fünf Personen. Die Fassung ist ausdrücklich ein **Gründungsentwurf**. Die Annahme, Wahl der Organe und Unterzeichnung erfolgen durch Menschen an der Gründungsversammlung. Steuerbefreiung und Handelsregisterpflicht werden separat anhand der tatsächlichen Tätigkeit geprüft.

Die einzige Textquelle ist `public/governance/statuten.de.json`. Die Website liest sie über `src/services/statutes.ts` und lädt die Statutenseite bei Bedarf nach. `npm run governance:generate` erzeugt daraus `public/governance/statuten.de.md` zum Download und für Agenten. `npm run governance:check` prüft die Übereinstimmung und läuft auch vor dem Build. Druckansicht bzw. PDF-Speicherung erfolgen über den Browser. Hinweise zur Annahme sind vom eigentlichen Statutentext getrennt.

`AGENTS.md` und `.github/copilot-instructions.md` übersetzen die Statuten in Arbeitsvorgaben für Codex und GitHub Copilot. Bei Statutenänderungen auch diese Vorgaben prüfen. Sie sind Projektinstructions, ersetzen keine Vereinsbeschlüsse und verleihen Agenten keine Organ- oder Vertretungsbefugnis. Die bisherigen Produkt- und Datenschutzangaben behalten ihren tatsächlichen Status.

Rechtsgrundlagen: [ZGB, Art. 60–79](https://www.fedlex.admin.ch/eli/cc/24/233_245_233/de) und [Luzerner Steuerbuch](https://steuerbuch.lu.ch/band2/unternehmenssteuerrecht/steuerbefreiung_juristischer_personen). Die Gründungsfassung sollte vor ihrer Annahme schweizerisch rechtlich geprüft werden; eine automatisch bestätigte Rechtsgültigkeit oder Steuerbefreiung wird nicht behauptet.

A responsive German/English React website with a static frontend and an optional Azure contact-agent backend, based on `here-to-help-website-konzept.pdf`. Built with TypeScript, Vite, Radix Themes, i18next, react-i18next and Lucide icons. Editorial AI-generated photography and the Inter font are bundled locally. No external image services, remote fonts, analytics or cookies. The explicitly started contact chat uses server-side persistence and local IndexedDB for pending messages and resume access.

## Development

Use Node.js 24.x for the website and contact API.

```sh
npm install
npm ci --prefix api
npm run dev
```

```sh
npm run lint
npm test
npm run build
npm run preview
```

## Structure

```text
src/
  components/   Shared layout, UI and responsive photography
  i18n/         Translation setup, typed keys and completeness tests
  locales/      German/English JSON dictionaries and editorial content
  hooks/        Crawlable static-page routing
  pages/        Page-level components
  services/     Content access boundary and content integrity tests
  styles/       Theme, layout, responsive and accessibility rules
  types/        Content contracts
public/         Static favicon and optimised local photographs
```

The website includes a home page, commissioned services, project listing with filters, five project detail views, working principles, participation, about, contact, transparency and a not-found view. The build pre-renders each German and English page into a directory with its own index.html; ordinary static hosts serve these pages without SPA rewrites. Radix supplies buttons, badges, accessible dialogs, segmented controls, callouts and form controls.

The main navigation has four entries: services, projects & references, participation and about. Projects and references share one introductory area and `PortfolioNavigation`, with separate linked views at the existing `/projekte/` and `/referenzen/` routes so direct links and browser history remain usable. Own initiatives and founder-contributed experience stay explicitly distinguished. Working principles remain accessible from About and the footer; the full small-budget process is presented on Services, with a short link from the working-method page instead of a duplicate process.

## Editing content

- `src/locales/{de,en}/references.json`: six examples of personal project experience contributed to Here to Help (YCL cloud infrastructure, a regatta administration prototype, redundant communications for Children’s Relief Bethlehem, website consulting plus an animal adoption prototype for Sirius, and photography/website work for Atelier Schnittpunkt Stans and LuCouture Luzern). Access through `src/services/references.ts`; the references page is loaded separately. No dates, uptime guarantees, endorsements or current contracts are inferred. Organisation names and Microsoft product terminology are checked against official sources; project contributions are supplied by the founder.

- `src/locales/{de,en}/ui.json`: all page copy, interface labels, accessibility labels, captions and form feedback.
- `src/locales/{de,en}/projects.json`: project names, status, copy, goals and optional external product URLs.
- `src/locales/{de,en}/images.json`: photographic image descriptions and crop positions. Local WebP files and image provenance are in `public/images/`.
- `src/locales/{de,en}/site.json`: navigation, commissioned services, principles, process, participation options and contact address. `budgetSteps` supplies the four-step approach for early-stage organisations on the services and working-method pages: understand the need, discuss the budget, maximise practical value and optionally involve the network for additional funding or voluntary contributions. Shared presentation lives in `BudgetApproach`; headings and labels live in `ui.json`.

`src/services/content.ts` is the only entry point for content. Editorial content remains local; the contact-agent API is a separate boundary and does not replace the content service. JSON is bundled at build time: rebuild after changing it. A future asynchronous data source will also require loading/error state in the consumers.

## Contact agent and Azure infrastructure

The contact page uses a conversational interface rather than a contact form. A separately deployed Azure Function App saves each message before AI processing, creates a lead once interest, name and email are known, and forwards full transcripts to the configured operator inbox. The chat remains open after submission. Later visitor messages and AI replies are appended to the same enquiry and forwarded as updates. The composer contains the send button; coloured status labels with icons and text distinguish pending transmission, processing, server confirmation and errors. A queue worker and recovery timer continue without an open browser. Incomplete conversations are also forwarded after a delay. IndexedDB stores pending operations with stable IDs and a local resume token.

The public build remains inactive unless the GitHub Actions variable `CONTACT_API_URL` (Vite: `VITE_CONTACT_API_URL`) points to a configured service. No API keys belong in Vite variables. The backend requires the existing OpenAI API, Cosmos DB, Azure Storage and Azure Communication Services email settings. No cloud deployment or real email send is performed by installing or building this repository.

Start a labelled local demonstration with `npm ci --prefix api`, `npm run dev --prefix api` and the usual `npm run dev` in another terminal. It uses synthetic test data and a local SQLite file, scripted replies and text-file exports instead of external services.

See [the German deployment guide](docs/contact-agent-azure.de.md), [Bicep](infra/main.bicep) and [example parameters](infra/main.example.bicepparam). The guide distinguishes infrastructure provisioning, application deployment and activation. User-confirmed intent authorises this contact-chat storage exception to the earlier static-only implementation instructions. The statutes remain unchanged.

## Languages

The header's DE/EN switch changes the language in place, preserving the current route, active project filter and contact chat. German is the default and fallback. Language is part of the URL (`/en/arbeitsweise/` or `/arbeitsweise/`), so shared links and refreshes retain it without cookies or language storage. Old hash links and language query parameters are migrated in the browser. Browser Back/Forward restores language changes.

Both languages are bundled with the static app: no runtime translation API or server is needed. The `ui` namespace holds interface translations; `content` holds editorial JSON. The translation keys are typed, and tests verify the same keys, interpolation placeholders, stable routes, project IDs and contact topic IDs in each language. Project counts use i18next plural forms.

For additional languages, create a corresponding locale directory, register it in `src/i18n/resources.ts`, update the supported language list/resolver and extend the switcher. Maintain translation key parity. Keep route paths, project IDs, image filename stems and topic IDs language-independent. Rebuild after edits.

Every public page is pre-rendered at build time in German and English. German uses the root paths and English uses `/en/`. i18next remains the translation layer; navigation and language changes preserve application state where appropriate. Search engines and social crawlers receive the visible page content and metadata without executing JavaScript.

## Publishing

`npm run build` produces `dist/`. Upload its contents to a static host. `base: "/"` targets domain-root hosting. The canonical origin is configured in `src/config/site.json`. The confirmed public domain is `https://hereto.help`; repository-subdirectory hosting requires a different base and URL configuration. For Azure Static Web Apps use app location `/`, leave API location blank and use output location `dist`. Do not deploy the development server.

Before public launch:

- Add Family Butler's product URL when access is ready to be promoted. The current core is scheduling, parenting time with holidays and handovers, and a childcare calendar. The project initiator confirms daily personal use of this area; this is not a claim of broad market readiness. Shared parenting remains in beta. Additional everyday modules such as tasks, shopping lists and study planning are early alpha versions with open scope, shown separately via the optional `development` content block. Recruitment prioritises interested businesses, sponsors and co-developers; a wider beta phase and commercial availability are intended to follow, without fixed dates or prices.
- Add the responsible operator, verified contact details, hosting privacy information and any required legal notice.
- Confirm legal form and financial support terms; the website accepts no payments and claims no tax deductibility.
- Keep Meet for Real and Safe Steps labelled as project ideas until their actual availability changes.
- Review the privacy/transparency text for the selected hosting provider.

## Concept review

The strongest direction in the concept is its clear human focus and emphasis on usefulness rather than screen time. The implementation uses a vivid teal, golden yellow, coral and blue palette with charcoal contrast, sans-serif Inter typography, distinct illustrations and visible development status. It retains the six proposed pages, transparent principles and participation paths. No app comparison results, team identities, commercial terms or nonprofit certifications are invented. The unresolved publishing details above remain explicit rather than appearing as finished services.

The original PDF is preserved unchanged.

## Current positioning

The home and services pages lead with consulting engagements for businesses and organisations: understand the underlying problem, clarify technical decisions, develop useful software and adopt AI in business operations and the software development process. Software consulting appears first in the service catalogue. A shared `ConsultingExample` presents a short introduction on Home and a full, explicitly hypothetical internal-request app example on Services; its bilingual copy lives in `site.json` under `consultingExample`.

The social vision has a separate Home section after the consulting offer and working approach. It describes the intended connection between volunteer technology specialists and social initiatives, including support to get started, without promising a working matching platform, funding or volunteer availability. The existing English trailer accompanies this vision. Consulting revenue is described as a possible foundation for fairly paid work and future social initiatives within the proposed association’s purpose and funding restrictions. Own projects continue to invite advisory and development contributions. Service IDs and enquiry topics remain stable across languages.

Confirmed Family Butler status comes from the project owner’s clarification on 2026-12-07. No screenshots, names or family records from the app are included in the website. The public project summary, detail notice and project-list notice distinguish the daily-use core, shared parenting beta and alpha extensions in both languages. The owner supplied the personal origin story after separation, including the concern about organising life with the children, their experience as a software architect, product owner and developer, daily use, and the invitation to develop around real needs. The owner also supplied AI-planning examples: holiday PDFs, rehearsal schedules from photos, and family meals or visits described in natural language. Optional `background` and `planning` blocks present these alongside continued access to traditional dashboards and forms. Office calendar synchronisation is a lower priority, not advertised as an existing integration. The AI examples are owner-confirmed descriptions, not the result of an independent end-to-end test. No blanket reliability or error-free automation claim is made.

Future aggregate traffic measurement is planned in `docs/discoverability.md`; no analytics has been activated.

The Digital Media & Parenting project is an unpublished guideline initiative for parents of children using digital media. Its bilingual copy describes the intended scope and invites participation without presenting draft guidance as published recommendations.

## GitHub repository

The source repository is `https://github.com/HereTo-Help/hereto.help`.
Dependencies (`node_modules/`), build output (`dist/`), temporary files and local credentials are excluded from Git. Source code, content, local images, governance drafts and the original website concept are included.

For the prepared initial upload, run from this project folder:

```sh
git push -u origin main
```

For later updates, review `git diff`, run the project checks, then stage and commit the intended files before pushing. GitHub may ask you to sign in using Git Credential Manager.

### GitHub Pages

The workflow in `.github/workflows/pages.yml` installs dependencies, runs lint and tests, builds the website and deploys only `dist/`. It runs on pushes to `main` and can also be started manually.

One-time setup:

1. Open the repository Settings > Pages.
2. Under Build and deployment, select GitHub Actions as the Source.
3. Open Actions > Deploy website to GitHub Pages > Run workflow and choose `main` if the initial run occurred before Pages was enabled.
4. Wait for both build and deploy jobs to succeed.

This build targets `https://hereto.help/`, with a generated CNAME file. Configure that custom domain and its DNS in Pages settings before publishing this routing change. The default `https://hereto-help.github.io/hereto.help/` repository subdirectory is not the target of this build.

After setup, pushes to `main` automatically update the published website. The launch prerequisites in the Publishing section still apply. `public/staticwebapp.config.json` is specific to Azure Static Web Apps; GitHub Pages does not apply its custom response headers.

## Search, social sharing and AI readers

See `docs/discoverability.md` for the implementation, crawler policy, account setup and launch checks. Editable page titles and descriptions are in `src/locales/{de,en}/seo.json`. `src/config/site.json` defines the canonical origin. `npm run build` generates 30 public HTML pages, a sitemap, robots.txt, accurate JSON-LD, Open Graph and Twitter cards, and optional source-derived agent content (`llms.txt`, Markdown and JSON). The build checks internal links, language alternates, metadata, social images and error-page indexing.

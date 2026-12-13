# Shiksha Setu

**Team Anvaya · India @ 71/100 Challenge · Techfest, IIT Bombay**

A working Grade 3 foundational learning pilot for rural West Bengal. Teachers diagnose a competency, decide who needs help, run a short activity and reassess. A persistent gap can become a support request with an owner, deadline, completion record and independent school verification.

![Teacher dashboard showing the learning cycle and priority queue](docs/classroom-overview.png)

## Run in one minute

Install **Node.js 22.14 or later**. The app has zero runtime npm dependencies. Git clone, then run:

```sh
git clone https://github.com/anurag-05-cmd/shikshasetu.git
cd shikshasetu
npm start
```

Open **http://localhost:4173**. Configuration is optional. Copy `.env.example` to `.env` to change the port, listening interface or SQLite database path. Keep the same database file between restarts. For production assets run `npm run build`, set `SETU_STATIC=dist` and start the server. Run `npm test` for the regression suite. The SQLite experimental warning on Node 22.14 is expected.

### Judge walkthrough

Choose **Start guided walkthrough** on the opening screen. The guide uses live forms and the same mutation rules as the classroom. It prepares two dated activity cycles, switches roles for administrative ownership, and finishes with the school verifying evidence. Its dates compress the pilot into a single sitting. Open **Judge demo** from any dashboard to resume. The guide's reset control starts a fresh private demonstration.

Every fresh browser session begins in its own synthetic workspace. Switch roles from the account control at the bottom of the navigation. Signing out ends access to that workspace. Sign-in and role switching require a connection.

| Demo username | Access |
| --- | --- |
| `teacher` | Assigned Grade 3 learners, groups, attendance, activities and progress |
| `headteacher` | Own school, learner barriers, escalation requests and verification |
| `mentor` | Cluster-level patterns, scoped tickets and assigned visits |
| `block` | Protected block indicators, resource coordination and assignment |
| `admin` | Pilot school directory, protected indicators and workflow administration |

**Shared public demo password:** `SetuDemo3!`. Accounts `teacher01` to `teacher10`, `headteacher01` to `headteacher10` and `mentor-c01` / `mentor-c02` are also available. These are deliberate judge personas inside a synthetic sandbox. They are unsuitable for a real school roster.

## Operational rules

| Event | Rule or follow-up |
| --- | --- |
| Diagnostic | Three competency-specific probes. At least two observed “not yet” outcomes suggest support. Absence and unassessed probes remain distinct. Keep the language, rubric, date and source. |
| Teacher decision | Confirm or override the recommendation. A changed decision requires a reason. Review suggested learners by competency, edit membership and choose a matched classroom card. |
| Intervention | Schedule an individual or group session and record actual delivery evidence. The pilot targets a completed activity within seven school days. Missed sessions trigger barrier review. |
| Reassessment | Equivalent probes within 14 calendar days of the first completed activity. Record a new result, remaining difficulty or missed observation. |
| Escalation | Two consecutive completed and reassessed cycles with a persistent gap in the same competency make mentor escalation available to the headteacher. |
| Administrative support | Requested → assigned → in progress → completed → verified. Record an owner, deadline and evidence. Blocking or declining needs a reason. School verification records a separate event from learner progress. |
| Block decisions | A publishable common gap across at least three schools signals mentoring or training. Repeated material requests and absence inform separate reviews. Small protected learner cells and related revealing splits are suppressed. |

### Pilot indicators

- **Timely support:** at least 80% of flagged learners receive a completed activity within seven school days. The demo calendar uses Monday–Friday.
- **Reassessment:** at least 75% of supported learners are reassessed within 14 calendar days of first activity.
- **Learning progress:** report comparable observed changes separately for literacy and numeracy, with sample sizes, missing endlines and uncertainty. There is no fixed progress target.
- **Administrative response:** median request-to-first-completed action at most 14 days. At least 75% of due actions should be verified on time.
- **Recording burden:** pilot target below 10 extra minutes per teacher per day. Teachers can enter their extra recording minutes for a day. The median uses one entry per teacher-day. Regional reporting requires ten distinct reporters. No measured field time is claimed.

All figures are synthetic. The initial dataset contains 10 schools, 300 Grade 3 learners, staff for two clusters, assessments, attendance, activities, cycles and tickets in multiple states. The 12-week pilot design is a before/after evaluation. Dashboard movements are descriptive.

## Classroom and offline use

Choose **Learners**, **Assessments**, **Learning groups**, **Interventions** or **Activity library** from a school workspace. The learner journey links probes, activity delivery, reassessment and escalation. Activity cards include materials, steps and print styles for paper teaching. Use the language switch for English or Bengali.

After a connected teacher login, the service worker caches the application shell. IndexedDB retains one scoped teacher view for up to 12 hours of offline access and queues classroom changes with unique event IDs. Reconnect and open the sync control to check pending items and review rejected changes. Role switching and sign-out require a clean queue. Offline use and service workers require localhost or HTTPS. Browser data clearing also clears unsynced entries.

### Data exchange

Use the classroom import/export dialog to download a sample, select CSV or JSON and import a compatible synthetic batch. Assessment columns are `schoolId,learnerId,grade,language,date,competency,rubric,probe1,probe2,probe3,result,source`. Use ISO dates, Grade 3, the learner's teaching language, rubric `FLN-PILOT-1`, and probe values `yes`, `no`, `absent` or `unassessed`. The server calculates the result from probes. Roster columns are `schoolId,name,language`. Imported rows are validated together. Use aggregate export from Impact & insights for mentor and block access.

## Verify the demonstration

| Command | Coverage |
| --- | --- |
| `npm test` | Domain and HTTP tests covering permissions, scope, proposals and overrides, group assignment, missed sessions, two-cycle escalation, evidence, verifier authority, privacy suppression, imports, server restart and isolation between judges. |
| `npm run build` | Checks JavaScript syntax, builds production assets, verifies the offline inventory and fingerprints the service worker. |
| `npm run test:browser` | Starts an isolated production server with a fresh SQLite database and browser profile. At 390 × 844, it clicks all eight walkthrough stages and switches roles three times, opens the verified request and checks for horizontal overflow. At 1440 × 960 it records an offline assessment, reloads, reconnects and checks exactly one stored entry. |
| `npm run build:worker` | Builds an optional standalone Worker with embedded assets and SQLite/D1 migrations. See [deployment prerequisites](DEPLOYMENT.md). |

The browser test requires desktop Chrome, Chromium or Edge. Set `EDGE_PATH` or `CHROME_PATH` if auto-detection cannot find an installation. To keep screenshots, run `npm run test:browser -- --screenshots ./captures`. Browser timings measure automated interaction and exclude reading time.

## Architecture and privacy

The requested Laravel/PostgreSQL stack was replaced with a dependency-free **Node.js HTTP API, SQLite and an installable ES-module PWA**. PHP and PostgreSQL were unavailable on the build machine. Native browser modules keep the judge install and offline bundle small. Business rules run on the server and are reused to project offline changes. A role-filtered snapshot is the only application data sent to the client.

- `core/workflow.mjs` implements transitions, validation, school/class authorization and evidence rules.
- `core/seed.mjs`, `catalog.mjs` and `view.mjs` generate field-shaped fixtures, teaching resources and scoped indicators.
- `core/api.mjs` handles cookie sessions, isolated rooms, optimistic concurrency and idempotent writes.
- `public/` contains the bilingual UI, classroom data exchange, offline client, service worker and judge guide.
- `drizzle/0000_demo.sql` creates the SQLite schema. Each room stores a compressed seed and its evolving records. Revision-checked updates keep concurrent mutations consistent.
- The learner name mapping is separate from competency records. School staff see only their assigned scope. Mentors, block officials and administrators receive protected aggregates and school action records. No Aadhaar or ad IDs are collected.
- Session cookies are HttpOnly and SameSite, and the service validates the origin of browser writes. Synthetic rooms have an 18-hour activity window. Expired rooms are cleaned on subsequent sign-ins. Use HTTPS at the deployment boundary and encrypted disks when appropriate.

### Deployment

A Docker host with **persistent disk** can run the complete backend and frontend:

```sh
docker build -t shiksha-setu .
docker volume create setu-data
docker run --rm -p 4173:4173 -v setu-data:/app/var shiksha-setu
```

Place an HTTPS reverse proxy in front of the container for public use and pass its exact external origin via `-e PUBLIC_ORIGIN=https://your-demo.example.org`. This enables secure cookies and origin checks behind TLS termination. Configure a single application instance with the mounted SQLite volume. A static-file host alone cannot serve the API. See [Worker deployments](DEPLOYMENT.md) for the Cloudflare Workers and D1 configuration and the standalone Sites build.

## Relationship to existing programmes

| Programme | Starting point for this prototype |
| --- | --- |
| [DIKSHA](https://ciet.ncert.gov.in/initiative/diksha?lang=en) | Competency-tagged teacher resources. The prototype adds assignment, delivery and reassessment records for its own activity cards. |
| [UDISE+](https://udiseplus.gov.in/) | School directory and institutional context. The pilot uses synthetic school identifiers and does not access official pupil records. |
| [PARAKH](https://www.ncert.nic.in/parakh/about.php?ln=en) | System-level assessment standards and competency findings. The local diagnostic uses its own versioned pilot rubric. |
| [Pratham TaRL](https://prathamdigital.net/about/teaching-at-the-right-level/) | Assessment, flexible learning groups, level-appropriate teaching and reassessment. Shiksha Setu connects persistent difficulty to a verified administrative response. |

No official integration, institutional approval, measured field outcome or regulatory certification is claimed. Before a real pilot, validate the rubric and bilingual activities with teachers, agree the local school calendar, replace demo login with individually provisioned staff accounts, verify retention/consent requirements and complete a field security review. Newly created school records are available in the demo directory; authenticatable demo staff are provided for the original ten schools.


# Worker deployments

The [README](README.md) covers the default Node server and Docker image. Both hosting options below run the same assessment rules and API in a Workers runtime. Each judge receives a separate, expiring workspace. Use synthetic data throughout the demo.

## Cloudflare Workers with D1

Use Node 22.14 or later, Wrangler 4 and a Cloudflare account with Workers and D1 access. Run the following commands in the repository root.

1. Build the public assets and create the database.

   ```sh
   npm run build
   wrangler login
   wrangler d1 create shiksha-setu
   ```

2. Copy `wrangler.example.jsonc` to `wrangler.jsonc`. Replace the placeholder `database_id` with the UUID returned by Cloudflare. Set the Worker name for your account. Keep `DB`, `ASSETS`, the `dist/client` asset directory and the `drizzle` migrations directory as configured.

3. Test the local deployment. Wrangler stores the local database separately from hosted D1.

   ```sh
   wrangler d1 migrations apply DB --local
   wrangler dev --local
   ```

4. Apply migrations to hosted D1 and deploy.

   ```sh
   wrangler d1 migrations apply DB --remote
   wrangler deploy
   ```

5. Open the URL returned by Wrangler with HTTPS. Start Judge Demo Mode, record an assessment and refresh. Verify the same learner and assessment appear. A second browser profile should open a separate workspace.

The worker delegates public asset requests to the `ASSETS` binding. API requests use the `DB` binding and return private, uncached responses. Cloudflare documents [asset binding configuration](https://developers.cloudflare.com/workers/static-assets/binding/) and [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/).

## Standalone ChatGPT Sites Worker

Use Node 22.14 or later and Bun 1.4 or later for this optional build. Bun is only used to bundle the Worker. The normal Node start, test and build commands have no Bun dependency.

1. Use a registered Site with hosted D1 support. The tracked `.openai/hosting.json` identifies this project's existing Site and declares the `DB` binding. For a separate Site, set its returned project ID before building.

2. Build from the commit being deployed.

   ```sh
   node scripts/build-worker.mjs
   ```

   The build runs the normal PWA build, embeds its public files and bundles the API into `dist/server/index.js`. It copies the Site manifest into `dist/.openai/hosting.json` and the ordered migration SQL into `dist/drizzle/`. Only the generated public assets enter the Worker. Data files, session tokens and the local SQLite database stay outside the package. If Bun is installed outside PATH, set `SETU_BUN` to its executable path.

3. Verify the standalone artifact.

   ```sh
   node --input-type=module -e "process.env.SETU_TEST_WORKER_BUNDLE='1'; await import('./test/worker.test.mjs')"
   ```

   This runs the actual generated fetch handler, signs in, saves an assessment and reads it back using a SQLite-backed D1 test adapter. It also checks every embedded public asset byte-for-byte against `dist/client/`. The standard test suite runs the source Worker against the same adapter.

4. Synchronise the commit to the registered Site's source repository and use the Sites publish workflow with that commit and its build output. The archive root must contain `.openai/hosting.json`, `server/index.js` and `drizzle/`. Sites provisions the hosted D1 binding and applies the migration SQL before uploading the Worker. Rebuild when source changes. A successful local build does not establish a public deployment URL.

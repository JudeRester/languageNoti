# German-Korean corpus shadow runbook

## First German word-set candidate — 2026-09-07 decision

`langti-de-ko-canary-2026-07-20.1` is selected as the first German word-set candidate: 24 lexemes and 30 sense-level learning entries with Korean glosses, German examples, and project-derived CEFR estimates.

Selection authorizes curation planning only. It does not authorize user display, recommendation, automatic vocabulary creation, or release activation. Promotion still requires external human review of every Korean gloss, German example, sense boundary, and CEFR estimate; attribution and PII/user-display gates; then a new immutable approved release.

## Scope and safety boundary

`langti-de-ko-canary-2026-07-20.1` contains 30 German senses with Korean glosses, German examples, and sense-scoped CEFR estimates. It is internal evaluation data, not production learning content.

- Korean glosses, examples, and CEFR estimates were curated by a project agent.
- External human review has not been completed.
- Seed glosses and examples remain `unreviewed`; the release manifest is `internal` and PostgreSQL stores it as `shadow`.
- The importer writes only `CorpusRelease`, `CorpusLexeme`, `CorpusSense`, `CorpusGloss`, and `CorpusExample`.
- It never creates `VocabularyItem` rows, recommends words, or attaches corpus senses to a user.
- MERLIN text CEFR is not used. Every CEFR value is a `derived`, sense-scoped project estimate with guideline evidence and confidence.

## Build and static audit

From the repository root in Bash:

```bash
npm run corpus:seed:de-ko:build
npm run corpus:seed:de-ko:audit
npm run corpus:shadow:de-ko
```

The third command is a dry run. It performs the full file audit and reports `databaseWrites: 0` and `releaseStatus: shadow`.

The tracked seed is under `data/corpus/seeds/de-ko-canary-v1/`. `records.jsonl` is an immutable v2 artifact; `release-manifest.json` pins its SHA-256, byte size, record count, policy version, source snapshots, license bundle, and attribution checksums.

When preparing a new release, use a new release ID. Do not rebuild changed content under an existing release ID. The builder commit can be pinned explicitly:

```bash
CORPUS_BUILDER_COMMIT="$(git rev-parse HEAD)" npm run corpus:seed:de-ko:build
npm run corpus:seed:de-ko:audit
```

## Shadow import

Apply the additive Prisma migration and regenerate the client first. Then load the PostgreSQL environment and import:

```bash
npm run prisma:generate
source ./scripts/load-env.sh .env
npm run corpus:shadow:de-ko:apply
```

The importer is idempotent. A second run skips matching immutable rows. It fails, without updating the release, when any of these differ:

- `records.jsonl` versus the release manifest checksum;
- an existing `CorpusRelease.artifactSha256` versus the seed checksum;
- the stored release-manifest checksum versus the local manifest;
- an existing lexeme, sense, gloss, or example fingerprint versus the seed row.

Verify the shadow state and that no user vocabulary was auto-created:

```bash
psql "$PSQL_DATABASE_URL" -X -v ON_ERROR_STOP=1 <<'SQL'
select release_key, status, artifact_sha256
from corpus_releases
where release_key = 'langti-de-ko-canary-2026-07-20.1';

select
  (select count(*) from corpus_lexemes l join corpus_releases r on r.id = l.release_id
    where r.release_key = 'langti-de-ko-canary-2026-07-20.1') as lexemes,
  (select count(*) from corpus_senses s join corpus_lexemes l on l.id = s.lexeme_id
    join corpus_releases r on r.id = l.release_id
    where r.release_key = 'langti-de-ko-canary-2026-07-20.1') as senses,
  (select count(*) from vocabulary_items where corpus_release_id is not null) as corpus_vocabulary_items;
SQL
```

Expected values are `shadow`, 24 lexemes, 30 senses, and zero automatically created corpus vocabulary items.

## Canary paths are intentionally separate

### Corpus shadow evaluation

Operators may inspect coverage, sense separation, provenance, CEFR labels, and Korean quality inside the database. No seed item may be shown to a user or registered as learning vocabulary.

### Real one-user canary

Until an external human review and a new approved release are complete, the real German-Korean canary must use manually entered `custom_sense` vocabulary only. The user or operator confirms the German term and Korean meaning explicitly. Do not select a `corpus_sense`, set `corpusReleaseId`, or run any automatic recommendation from this seed.

### Promotion after external human review

Promotion requires an external reviewer to check each Korean gloss, German example, sense boundary, and CEFR estimate. Publish corrections under a new immutable release ID, mark only actually reviewed fields `reviewed`, rerun license/content gates, and require an explicit activation step. Shadow import alone can never activate a release.

## License boundary

The German lexemes, senses, forms, and English glosses are derived from Kaikki's English-Wiktionary extract and are handled as CC BY-SA 4.0. Korean translations are adaptations; project-authored examples and metadata are distributed in the same license-family artifact. Commercial use, modification, storage, display, and redistribution are allowed subject to attribution, share-alike, change indication, and notice preservation. See the seed's `ATTRIBUTION.md`, `license-manifest.json`, and source manifests. This runbook records the project's compliance decision, not legal advice.

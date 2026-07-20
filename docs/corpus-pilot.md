# Multilingual Corpus Pilot

Status: active research track — not integrated into the bot

## Decision

조건을 모두 충족하는 단일 무료 코퍼스는 확인되지 않았다. 파일럿은 출처를 역할별로 결합한다.

| Role | Source | Language | CEFR unit | License |
| --- | --- | --- | --- | --- |
| meanings, senses, forms, examples | Wiktionary via Kaikki/Wiktextract | English, German | none | CC BY-SA 4.0 conditions |
| source CEFR labels | Octanove Vocabulary Profile | English C1/C2 | lexeme/POS | CC BY-SA 4.0 |
| source CEFR labels and usage texts | MERLIN 1.2 | German | text | CC BY-SA 4.0 |
| source CEFR labels and frequency | Swedish Kelly | Swedish | lexeme | CC BY 4.0 |

German is mandatory. The first German collection includes all 1,033 MERLIN German learner texts and a sense-rich Kaikki seed lexicon.

## Collected Snapshot

The 2026-07-20 audit passed with:

- English: 1,193 lexemes, 1,733 senses, 991 examples
- German: 45 lexemes, 184 senses, 185 examples, and 1,033 CEFR-rated texts
- Swedish: 8,425 lexemes and 245 examples
- CEFR annotations: 9,631 lexeme-scoped and 1,033 text-scoped

The committed summary and checksum-manifest digest are in `data/corpus/pilot-snapshot.json`.

## Non-negotiable Granularity Rule

A CEFR label is stored with its scope:

- `lexeme`: source labels a headword/POS pair
- `sense`: source or reviewed project annotation labels one meaning
- `example`: source or reviewed project annotation labels one usage example
- `text`: source labels a complete learner text

MERLIN's text label is not copied to every word or sense. Octanove's headword label is not described as a source-provided sense label. A later mapping may create a `mapped` or `derived` annotation only with evidence and confidence.

## License Gate

`data/corpus/sources.json` is the intake allowlist. A source enters a commercial build only when commercial use, modification, storage, and redistribution are all allowed. Attribution, share-alike, change notices, and source-specific notices remain mandatory.

The following are excluded for now:

- CEFR-J A1-B2: commercial use is stated, but modification and redistribution rights are not explicit enough for this gate.
- UniversalCEFR aggregate: upstream licenses are mixed, including non-commercial and unclear terms.
- English Vocabulary Profile: useful sense-level labels, but commercial modification and redistribution rights were not verified.

This is an engineering intake decision, not legal advice. Re-check terms before publishing a data dump.

## Reproduce

Requirements: Linux, Bash, Node.js 22+, `curl`, `tar`, and `sha256sum`. PostgreSQL and Docker are not used.

```bash
npm run corpus:fetch
npm run corpus:build
npm run corpus:audit
npm run corpus:standards:audit
```

The fetch command downloads about 20 MB plus small German word files and occupies about 73 MB after MERLIN extraction. It uses six parallel requests for the German seed. The build writes:

- `data/corpus/derived/pilot-v1/lexemes.jsonl`
- `data/corpus/derived/pilot-v1/texts.jsonl`
- `data/corpus/derived/pilot-v1/report.json`

Raw and derived files are local artifacts and are ignored by Git. `CHECKSUMS.sha256` records the exact fetched bytes. Rolling Wiktionary snapshots must be re-audited when refreshed.

Any redistributed data package must include `data/corpus/ATTRIBUTION.md` and `data/corpus/sources.json`.

## Data Model

All languages use `data/corpus/schema-v1.json`. A lexeme contains language, lemma, POS, forms, zero or more distinct senses, usage examples, scoped CEFR annotations, provenance, and source-specific attributes. A text contains language, content, scoped CEFR annotations, provenance, and minimized metadata.

The model permits missing fields as empty arrays where the source does not provide them. Missing sense-level CEFR is represented as missing data, never inferred silently.

`schema-v1.json` is the immutable pilot format. New collections and new product-facing releases use the separate v2 record, source-manifest, release-manifest, and collection-policy contracts in [Corpus Dataset Standard](./corpus-dataset-standard.md). The v2 model adds stable lineage and revision IDs, field-level provenance, translation lineage, explicit CEFR target IDs, content quality tiers, and immutable release manifests.

## Attribution Boundary

The app code keeps its own license boundary. Redistributed Wiktionary-, MERLIN-, or Octanove-derived data must carry attribution and CC BY-SA-compatible share-alike terms. Swedish Kelly-derived records require CC BY 4.0 attribution. Do not remove upstream notices or mix quarantined sources into the approved output.

# Corpus Attribution and Change Notice

Ship this file and `sources.json` with any redistributed pilot data. This notice covers only the approved sources in the current pipeline.

## Wiktionary via Kaikki/Wiktextract

- Source projects: Simple English Wiktionary and English Wiktionary contributors
- Extractor and distribution: Tatu Ylonen, Wiktextract and Kaikki.org
- Source pages: https://kaikki.org/dictionary/rawdata.html and https://kaikki.org/dictionary/German/index.html
- License terms: https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use
- Applied project terms: CC BY-SA 4.0 attribution, share-alike, change indication, and preservation of applicable notices

## Octanove Vocabulary Profile C1/C2 1.0

- Creator: Octanove Labs
- Distribution: Open Language Profiles, https://github.com/openlanguageprofiles/olp-en-cefrj
- License: CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/

## MERLIN Written Learner Corpus 1.2

- Creators: MERLIN project authors listed by the official repository record
- Repository: https://clarin.eurac.edu/repository/xmlui/handle/20.500.12124/59
- Project: https://www.merlin-platform.eu/
- License: CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/

## Swedish Kelly

- Citation: Elena Volodina and Sofie Johansson Kokkinakis (2017), Kelly, updated 2017-09-15, DOI 10.23695/6act-rs25
- Source: https://spraakbanken.gu.se/en/resources/kelly
- License for the downloaded XML: CC BY 4.0, https://creativecommons.org/licenses/by/4.0/

## LangTi Changes

On 2026-07-20, LangTi:

- selected a subset of English and German Wiktionary-derived entries;
- joined English headword/POS records to Octanove C1/C2 labels;
- selected German MERLIN texts and minimized their metadata;
- converted Swedish Kelly entries into the shared JSONL model;
- normalized POS names, forms, senses, examples, and provenance;
- retained CEFR granularity instead of promoting text or lexeme labels to senses.

LangTi does not claim that a source supplied sense-level CEFR labels. Further modifications must be identified, and share-alike obligations must be retained for CC BY-SA-derived data.

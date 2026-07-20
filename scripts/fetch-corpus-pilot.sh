#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
raw_root="${repo_root}/data/corpus/raw"
seed_file="${repo_root}/data/corpus/seeds/de-lemmas.txt"

for command_name in curl tar sha256sum; do
  if ! command -v "${command_name}" >/dev/null 2>&1; then
    echo "Missing required command: ${command_name}" >&2
    exit 1
  fi
done

mkdir -p "${raw_root}/kaikki-simple-en" "${raw_root}/kaikki-de-seed" "${raw_root}/octanove-en-c1c2" "${raw_root}/merlin-v1.2" "${raw_root}/kelly-sv"

download() {
  local url="$1"
  local target="$2"
  if [[ -s "${target}" ]]; then
    echo "keep  ${target#"${repo_root}/"}"
    return
  fi

  local partial="${target}.part"
  echo "fetch ${url}"
  curl --fail --location --retry 3 --retry-all-errors --output "${partial}" "${url}"
  mv "${partial}" "${target}"
}

download "https://kaikki.org/dictionary/downloads/simple/simple-extract.jsonl.gz" "${raw_root}/kaikki-simple-en/simple-extract.jsonl.gz"

download "https://raw.githubusercontent.com/openlanguageprofiles/olp-en-cefrj/master/octanove-vocabulary-profile-c1c2-1.0.csv" "${raw_root}/octanove-en-c1c2/octanove-vocabulary-profile-c1c2-1.0.csv"

download "https://svn.spraakbanken.gu.se/sb-arkiv/pub/lexikon/kelly/kelly.xml" "${raw_root}/kelly-sv/kelly.xml"

download "https://gitlab.inf.unibz.it/commul/merlin-platform/merlin-metadata/-/archive/v1.2/merlin-metadata-v1.2.tar.gz" "${raw_root}/merlin-v1.2/merlin-metadata-v1.2.tar.gz"

download "https://gitlab.inf.unibz.it/commul/merlin-platform/merlin-text/-/archive/v1.2/merlin-text-v1.2.tar.gz" "${raw_root}/merlin-v1.2/merlin-text-v1.2.tar.gz"

fetch_german_lemma() {
  local lemma="$1"
  if [[ ! "${lemma}" =~ ^[A-Za-z]+$ ]]; then
    echo "German seed must be ASCII letters only: ${lemma}" >&2
    return 1
  fi

  local first="${lemma:0:1}"
  local first2="${lemma:0:2}"
  local target="${RAW_GERMAN_DIR}/${lemma}.jsonl"
  if [[ -s "${target}" ]]; then
    echo "keep  ${target#"${REPO_ROOT}/"}"
    return
  fi

  local url="https://kaikki.org/dictionary/German/meaning/${first}/${first2}/${lemma}.jsonl"
  local partial="${target}.part"
  echo "fetch ${url}"
  curl --fail --location --retry 3 --retry-all-errors --output "${partial}" "${url}"
  mv "${partial}" "${target}"
}

export -f fetch_german_lemma
export RAW_GERMAN_DIR="${raw_root}/kaikki-de-seed"
export REPO_ROOT="${repo_root}"
sed -e '/^[[:space:]]*#/d' -e '/^[[:space:]]*$/d' "${seed_file}" | xargs -r -n 1 -P 6 bash -c 'fetch_german_lemma "$1"' _

if [[ ! -d "${raw_root}/merlin-v1.2/merlin-text-v1.2" ]]; then
  tar -xzf "${raw_root}/merlin-v1.2/merlin-text-v1.2.tar.gz" -C "${raw_root}/merlin-v1.2"
fi

if [[ ! -d "${raw_root}/merlin-v1.2/merlin-metadata-v1.2" ]]; then
  tar -xzf "${raw_root}/merlin-v1.2/merlin-metadata-v1.2.tar.gz" -C "${raw_root}/merlin-v1.2"
fi

(
  cd "${raw_root}"
  {
    find kaikki-de-seed -maxdepth 1 -type f -name '*.jsonl' -print
    printf '%s\n' "kaikki-simple-en/simple-extract.jsonl.gz" "octanove-en-c1c2/octanove-vocabulary-profile-c1c2-1.0.csv" "kelly-sv/kelly.xml" "merlin-v1.2/merlin-metadata-v1.2.tar.gz" "merlin-v1.2/merlin-text-v1.2.tar.gz"
  } | LC_ALL=C sort | xargs sha256sum > CHECKSUMS.sha256.part
  mv CHECKSUMS.sha256.part CHECKSUMS.sha256
)

echo "Corpus sources fetched."
echo "Checksums: data/corpus/raw/CHECKSUMS.sha256"

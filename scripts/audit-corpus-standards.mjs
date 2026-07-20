#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const corpusRoot = path.join(repoRoot, "data", "corpus");
const failures = [];

function fail(message) {
  failures.push(message);
}

function requireValue(condition, message) {
  if (!condition) {
    fail(message);
  }
}

async function readJson(name) {
  const value = JSON.parse(await readFile(path.join(corpusRoot, name), "utf8"));
  return value;
}

function auditSchemaStructure(schema, name) {
  const defs = schema.$defs || {};

  function visit(value, location) {
    if (Array.isArray(value)) {
      value.forEach((item, index) => visit(item, location + "/" + index));
      return;
    }
    if (!value || typeof value !== "object") {
      return;
    }
    if (typeof value.$ref === "string" && value.$ref.startsWith("#/$defs/")) {
      const key = value.$ref.slice("#/$defs/".length);
      requireValue(Object.hasOwn(defs, key), name + " has an unresolved internal ref at " + location + ": " + value.$ref);
    }
    if (Array.isArray(value.required) && value.properties) {
      for (const requiredName of value.required) {
        requireValue(
          Object.hasOwn(value.properties, requiredName),
          name + " requires an undefined property at " + location + ": " + requiredName
        );
      }
    }
    for (const [key, child] of Object.entries(value)) {
      visit(child, location + "/" + key);
    }
  }

  visit(schema, "#");
}

async function main() {
  const [recordSchema, sourceSchema, releaseSchema, policy] = await Promise.all([
    readJson("schema-v2.json"),
    readJson("source-manifest-schema-v2.json"),
    readJson("release-manifest-schema-v2.json"),
    readJson("collection-policy-v1.json")
  ]);

  requireValue(recordSchema.$schema?.includes("2020-12"), "record schema must use JSON Schema 2020-12");
  requireValue(recordSchema.$id?.endsWith("corpus-record-v2.json"), "record schema ID mismatch");
  requireValue(recordSchema.$defs?.lexemeRecord, "record schema must define lexemeRecord");
  requireValue(recordSchema.$defs?.textRecord, "record schema must define textRecord");
  requireValue(recordSchema.$defs?.sense, "record schema must define sense");
  requireValue(recordSchema.$defs?.gloss, "record schema must define gloss");
  requireValue(recordSchema.$defs?.example, "record schema must define example");
  requireValue(recordSchema.$defs?.cefrAnnotation, "record schema must define CEFR annotation");
  requireValue(recordSchema.$defs?.provenance, "record schema must define provenance");

  requireValue(sourceSchema.$id?.endsWith("corpus-source-manifest-v2.json"), "source manifest schema ID mismatch");
  requireValue(releaseSchema.$id?.endsWith("corpus-release-manifest-v2.json"), "release manifest schema ID mismatch");
  requireValue(releaseSchema.properties?.immutable?.const === true, "release manifest must require immutable releases");
  auditSchemaStructure(recordSchema, "record schema");
  auditSchemaStructure(sourceSchema, "source manifest schema");
  auditSchemaStructure(releaseSchema, "release manifest schema");

  requireValue(policy.status === "active", "collection policy must be active");
  requireValue(policy.contracts?.recordSchema === "schema-v2.json", "policy record schema reference mismatch");
  requireValue(policy.decisionModel?.unknownBlocks === true, "unknown decisions must block");

  const stages = new Map(policy.approvalStages?.map((stage) => [stage.id, stage]));
  for (const stage of ["collect", "internalUse", "userDisplay", "redistribute"]) {
    requireValue(stages.has(stage), "missing approval stage: " + stage);
    requireValue(stages.get(stage)?.blockingGates?.length > 0, stage + " must have blocking gates");
  }
  requireValue(stages.get("userDisplay")?.prerequisites?.includes("internalUse"), "userDisplay must require internalUse");
  requireValue(stages.get("redistribute")?.prerequisites?.includes("internalUse"), "redistribute must require internalUse");

  const tiers = new Map(policy.contentTiers?.map((tier) => [tier.id, tier]));
  for (const tier of ["quarantined", "research-only", "searchable", "user-selectable", "recommendable"]) {
    requireValue(tiers.has(tier), "missing content tier: " + tier);
  }
  requireValue(
    tiers.get("recommendable")?.minimumConditions?.includes("reviewed-gloss-in-explanation-language"),
    "recommendable content must require a reviewed gloss"
  );
  requireValue(
    tiers.get("recommendable")?.minimumConditions?.includes("sense-linked-target-language-example"),
    "recommendable content must require a sense-linked example"
  );

  requireValue(policy.cefrRules?.targetIdRequired === true, "CEFR target ID must be required");
  requireValue(
    policy.cefrRules?.prohibitedPromotions?.includes("text-to-sense"),
    "text-to-sense CEFR promotion must be prohibited"
  );
  requireValue(
    policy.glossRules?.fallbackLanguageRequiresUserOptIn === true,
    "fallback language must require user opt-in"
  );
  requireValue(
    policy.glossRules?.firstGermanCanaryAllowsUnreviewedMachineTranslation === false,
    "first German canary must block unreviewed machine translation"
  );
  requireValue(policy.languageRules?.de?.mandatoryPilotLanguage === true, "German must remain mandatory");
  requireValue(
    policy.languageRules?.de?.merlinWordOrSenseCefr === "prohibited",
    "MERLIN word/sense CEFR promotion must be prohibited"
  );
  requireValue(policy.releaseRules?.overwriteExistingRelease === false, "release overwrite must be prohibited");
  requireValue(policy.releaseRules?.branchOrLatestReferenceAllowed === false, "branch/latest release references must be prohibited");

  const approved = new Map(policy.approvedProductDecisions?.map((decision) => [decision.id, decision]));
  for (let number = 1; number <= 8; number += 1) {
    const id = "D-" + String(number).padStart(2, "0");
    requireValue(approved.get(id)?.status === "approved", id + " must be recorded as approved");
  }
  const resetDecision = approved.get("D-04");
  requireValue(
    resetDecision?.executionStatus === "not-executed" || resetDecision?.executionStatus === "executed",
    "test-data reset execution status must be explicit"
  );
  if (resetDecision?.executionStatus === "executed") {
    requireValue(
      /^[a-f0-9]{64}$/.test(resetDecision.backupSha256 ?? ""),
      "executed test-data reset must record the backup SHA-256"
    );
    requireValue(
      resetDecision.preservedTables?.includes("users") && resetDecision.preservedTables?.includes("user_settings"),
      "executed test-data reset must record preserved users and user_settings"
    );
  }

  if (failures.length) {
    console.error("Corpus standards audit failed:");
    for (const message of failures) {
      console.error("- " + message);
    }
    process.exitCode = 1;
    return;
  }

  console.log("Corpus standards audit passed.");
  console.log(JSON.stringify({
    recordSchema: recordSchema.$id,
    sourceManifestSchema: sourceSchema.$id,
    releaseManifestSchema: releaseSchema.$id,
    policyVersion: policy.policyVersion,
    approvalStages: [...stages.keys()],
    contentTiers: [...tiers.keys()],
    approvedProductDecisions: [...approved.keys()]
  }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

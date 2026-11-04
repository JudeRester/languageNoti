const allowedContentKinds = new Set(["dictionary", "authentic", "learner", "generated"]);
const allowedReviewStatuses = new Set(["source", "unreviewed", "reviewed", "rejected"]);
const allowedPiiClassifications = new Set(["none", "potential", "personal", "sensitive", "unknown"]);
const allowedPiiReviewStatuses = new Set(["pending", "automated", "human-reviewed", "blocked"]);
const forbiddenExamplePrefix = "Dies ist ein Beispielsatz mit ";

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

function indexUniqueById(items, label, recordId) {
  requireCondition(Array.isArray(items), recordId + ": " + label + " must be an array");
  const index = new Map();
  for (const item of items) {
    requireCondition(typeof item?.id === "string" && item.id.length > 0, recordId + ": " + label + " ID missing");
    requireCondition(!index.has(item.id), recordId + ": duplicate " + label + " ID " + item.id);
    index.set(item.id, item);
  }
  return index;
}

export function isForbiddenExamplePlaceholder(text) {
  return typeof text === "string" && text.trim().startsWith(forbiddenExamplePrefix);
}

export function validateRecordExamples(record) {
  const recordId = record?.revisionId || record?.lexemeId || "record";
  const senses = indexUniqueById(record?.senses, "sense", recordId);
  const examples = indexUniqueById(record?.examples, "example", recordId);
  const provenance = indexUniqueById(record?.provenance, "provenance", recordId);

  for (const sense of senses.values()) {
    requireCondition(Array.isArray(sense.exampleIds), sense.id + ": exampleIds must be an array");
    requireCondition(new Set(sense.exampleIds).size === sense.exampleIds.length, sense.id + ": duplicate example ID");
    for (const exampleId of sense.exampleIds) {
      const example = examples.get(exampleId);
      requireCondition(example, sense.id + ": dangling example ID " + exampleId);
      requireCondition(
        Array.isArray(example.senseIds) && example.senseIds.includes(sense.id),
        sense.id + ": example reverse reference missing " + exampleId,
      );
    }
  }

  for (const example of examples.values()) {
    requireCondition(typeof example.text === "string" && example.text.trim().length > 0, example.id + ": text missing");
    requireCondition(!isForbiddenExamplePlaceholder(example.text), example.id + ": forbidden example placeholder");
    requireCondition(typeof example.language === "string" && example.language.length > 0, example.id + ": language missing");
    requireCondition(allowedContentKinds.has(example.contentKind), example.id + ": invalid content kind");
    requireCondition(allowedReviewStatuses.has(example.reviewStatus), example.id + ": invalid review status");
    requireCondition(Array.isArray(example.senseIds) && example.senseIds.length > 0, example.id + ": senseIds missing");
    requireCondition(new Set(example.senseIds).size === example.senseIds.length, example.id + ": duplicate sense ID");
    for (const senseId of example.senseIds) {
      const sense = senses.get(senseId);
      requireCondition(sense, example.id + ": unknown sense ID " + senseId);
      requireCondition(sense.exampleIds.includes(example.id), example.id + ": sense reverse reference missing " + senseId);
    }

    requireCondition(
      Array.isArray(example.provenanceRefs) && example.provenanceRefs.length > 0,
      example.id + ": provenanceRefs missing",
    );
    for (const provenanceId of example.provenanceRefs) {
      requireCondition(provenance.has(provenanceId), example.id + ": unknown provenance ID " + provenanceId);
    }

    requireCondition(example.pii && typeof example.pii === "object", example.id + ": PII assessment missing");
    requireCondition(
      allowedPiiClassifications.has(example.pii.classification),
      example.id + ": invalid PII classification",
    );
    requireCondition(
      allowedPiiReviewStatuses.has(example.pii.reviewStatus),
      example.id + ": invalid PII review status",
    );
    if (example.pii.evidenceRefs !== undefined) {
      requireCondition(Array.isArray(example.pii.evidenceRefs), example.id + ": PII evidenceRefs must be an array");
      for (const provenanceId of example.pii.evidenceRefs) {
        requireCondition(provenance.has(provenanceId), example.id + ": unknown PII evidence ID " + provenanceId);
      }
    }
  }

  return { senses: senses.size, examples: examples.size };
}

export type ExposureCallback =
  | {
      kind: "review";
      batchId: string;
    }
  | {
      kind: "read";
      batchId: string;
    };

export function parseExposureCallback(data: string): ExposureCallback | null {
  const parts = data.split(":");
  if (parts[0] !== "ex" || parts.length !== 3) {
    return null;
  }

  const batchId = parts[2];
  if (!batchId) {
    return null;
  }

  if (parts[1] === "r") {
    return { kind: "review", batchId };
  }

  if (parts[1] === "read") {
    return { kind: "read", batchId };
  }

  return null;
}

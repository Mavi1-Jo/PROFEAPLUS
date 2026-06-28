export interface CompactSafeContextOptions {
  maxStringLength?: number;
  maxArrayItems?: number;
  preserveKeys?: string[];
  dropKeys?: string[];
}

export interface CompactSafeContextResult<T> {
  compacted: T;
  removedKeys: string[];
  truncatedKeys: string[];
  estimatedBeforeChars: number;
  estimatedAfterChars: number;
  estimatedReductionPercent: number;
}

const DEFAULT_DROP_KEYS = [
  "teacherMessage",
  "uiMessage",
  "safeModeNotice",
  "notice",
  "descriptionForTeacher",
  "toastMessage",
  "debug",
  "raw",
  "originalText",
  "studentName",
  "guardianName",
  "email",
  "phone",
  "rut",
  "studentId",
  "courseId",
  "institutionId",
  "userId"
];

const DEFAULT_PRESERVE_KEYS = [
  "teacherReviewRequired",
  "subject",
  "level",
  "objective",
  "outputType",
  "rubric",
  "learningNeed",
  "strengths",
  "needs",
  "constraints",
  "studentAlias"
];

export function compactSafeContext<T>(
  input: T,
  options?: CompactSafeContextOptions
): CompactSafeContextResult<T> {
  const maxStringLength = options?.maxStringLength ?? 3000;
  const maxArrayItems = options?.maxArrayItems ?? 20;
  
  const dropKeys = new Set([
    ...DEFAULT_DROP_KEYS,
    ...(options?.dropKeys || [])
  ].map(k => k.toLowerCase()));
  
  const preserveKeys = new Set([
    ...DEFAULT_PRESERVE_KEYS,
    ...(options?.preserveKeys || [])
  ].map(k => k.toLowerCase()));

  const removedKeys: string[] = [];
  const truncatedKeys: string[] = [];

  const originalJson = JSON.stringify(input);
  const estimatedBeforeChars = originalJson ? originalJson.length : 0;

  function processValue(key: string, value: unknown): unknown {
    const lowerKey = key.toLowerCase();

    // Always preserve explicit preserveKeys regardless of other rules
    if (preserveKeys.has(lowerKey)) {
      return value;
    }

    // Drop explicitly forbidden keys
    if (dropKeys.has(lowerKey)) {
      removedKeys.push(key);
      return undefined;
    }

    // Drop null, undefined, empty strings
    if (value === null || value === undefined || value === "") {
      removedKeys.push(key);
      return undefined;
    }

    // Process Arrays
    if (Array.isArray(value)) {
      if (value.length === 0) {
        removedKeys.push(key);
        return undefined;
      }
      
      const processedArray = value.map((v) => {
        if (typeof v === 'object' && v !== null) {
          return processObject(v as Record<string, unknown>); // Can't track nested keys easily here, but we can recurse
        }
        return v;
      });

      if (processedArray.length > maxArrayItems) {
        truncatedKeys.push(key);
        return processedArray.slice(0, maxArrayItems);
      }
      return processedArray;
    }

    // Process Objects
    if (typeof value === "object" && value !== null) {
      const processedObj = processObject(value as Record<string, unknown>);
      if (Object.keys(processedObj).length === 0) {
        removedKeys.push(key);
        return undefined;
      }
      return processedObj;
    }

    // Process Strings
    if (typeof value === "string") {
      if (value.length > maxStringLength) {
        truncatedKeys.push(key);
        return value.substring(0, maxStringLength) + "... [Truncado por límite de contexto]";
      }
    }

    return value;
  }

  function processObject(obj: Record<string, unknown>): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      const processedValue = processValue(key, value);
      if (processedValue !== undefined) {
        result[key] = processedValue;
      }
    }
    return result;
  }

  // Handle if root is array or primitive (rare for context payload, but possible)
  let compacted: unknown;
  if (Array.isArray(input)) {
    compacted = processValue("root", input) || [];
  } else if (typeof input === "object" && input !== null) {
    compacted = processObject(input as Record<string, unknown>);
  } else {
    compacted = input;
  }

  const compactedJson = JSON.stringify(compacted);
  const estimatedAfterChars = compactedJson ? compactedJson.length : 0;
  const estimatedReductionPercent = estimatedBeforeChars > 0 
    ? ((estimatedBeforeChars - estimatedAfterChars) / estimatedBeforeChars) * 100 
    : 0;

  return {
    compacted: compacted as T,
    removedKeys,
    truncatedKeys,
    estimatedBeforeChars,
    estimatedAfterChars,
    estimatedReductionPercent
  };
}

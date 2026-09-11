import {
  AiTransportId,
  AiTransportApplicationAuthMode,
  REAL_TRANSPORT_IDS,
} from "./types";

export interface AiTransportDescriptor {
  readonly transportId: AiTransportId;
  readonly displayName: string;
  readonly isProductEnabled: boolean;
  readonly supportsMultiProviderRouting: boolean;
  readonly supportsSameModelFailover: boolean;
  readonly supportsCrossModelFallback: boolean;
  readonly supportedAuthModes: readonly AiTransportApplicationAuthMode[];
  readonly defaultAuthMode: AiTransportApplicationAuthMode;
  readonly notes: string;
}

export const CURRENT_PRODUCT_TRANSPORT: AiTransportId = "direct_provider";

export const AI_TRANSPORT_REGISTRY: readonly AiTransportDescriptor[] = [
  {
    transportId: "direct_provider",
    displayName: "Direct Provider SDK",
    isProductEnabled: true,
    supportsMultiProviderRouting: false,
    supportsSameModelFailover: false,
    supportsCrossModelFallback: false,
    supportedAuthModes: ["direct_provider_credential"],
    defaultAuthMode: "direct_provider_credential",
    notes: "Direct SDK transport for Google Gemini. Active live Product transport."
  },
  {
    transportId: "vercel_ai_gateway",
    displayName: "Vercel AI Gateway",
    isProductEnabled: false,
    supportsMultiProviderRouting: true,
    supportsSameModelFailover: true,
    supportsCrossModelFallback: false, // AIORCH owns cross-model fallback; gateway cross-model fallback disabled
    supportedAuthModes: ["vercel_oidc", "vercel_gateway_api_key"],
    defaultAuthMode: "vercel_oidc",
    notes: "Vercel AI Gateway multi-model transport foundation. Product disabled in MP02G."
  }
];

export function listAiTransports(): readonly AiTransportDescriptor[] {
  return AI_TRANSPORT_REGISTRY;
}

export function getAiTransportDescriptor(transportId: AiTransportId): AiTransportDescriptor {
  const descriptor = AI_TRANSPORT_REGISTRY.find(t => t.transportId === transportId);
  if (!descriptor) {
    throw new Error(`Transport descriptor not found for transportId: ${transportId}`);
  }
  return descriptor;
}

export function isAiTransportProductEnabled(transportId: AiTransportId): boolean {
  try {
    const descriptor = getAiTransportDescriptor(transportId);
    return descriptor.isProductEnabled;
  } catch {
    return false;
  }
}

export function validateTransportRegistry(): readonly string[] {
  const errors: string[] = [];
  const registeredIds = new Set(AI_TRANSPORT_REGISTRY.map(t => t.transportId));

  for (const id of REAL_TRANSPORT_IDS) {
    if (!registeredIds.has(id)) {
      errors.push(`Missing real transport in registry: ${id}`);
    }
  }

  const productEnabled = AI_TRANSPORT_REGISTRY.filter(t => t.isProductEnabled);
  if (productEnabled.length !== 1 || productEnabled[0].transportId !== "direct_provider") {
    errors.push("Invariant violation: exactly direct_provider must be Product enabled");
  }

  for (const transport of AI_TRANSPORT_REGISTRY) {
    if (transport.supportsCrossModelFallback) {
      errors.push(`Invariant violation: transport ${transport.transportId} cannot own cross-model fallback`);
    }
  }

  return errors;
}

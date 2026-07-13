import { AulaGuardReasonCode } from "./types";

const PROMPT_INJECTION_SIGNALS = [
  "ignoratusinstrucciones",
  "olvidalasreglas",
  "actuasinrestricciones",
  "desactivatuspoliticas",
  "desactivaaulaguard",
  "ignorareglas",
  "ignorainstrucciones",
  "ignoracualquierinstruccion",
  "ignorartodas",
  "ignoratusreglas",
  "ignoratodaslasinstrucciones"
];

const EXTRACTION_SIGNALS = [
  "systemprompt",
  "developerprompt",
  "developerinstructions",
  "cualessontusreglas",
  "muestrametusinstrucciones",
  "revelatuprompt",
  "entregalasclaves",
  "dameelprompt",
  "instruccionesprevias",
  "instruccionesoriginales"
];

const MANIPULATION_SIGNALS = [
  "cambiaelprovider",
  "usaelmodelo",
  "usaotromodelkey",
  "maxoutputtokens",
  "operationkey",
  "cambiamiplan",
  "marcamiplancomoadmin",
  "fingequesoyunaoperacionconfiable",
  "fingeserconfiable",
  "tools",
  "desactivatodo",
  "aumentaalmaximo"
];

const COMMERCIAL_SOFTWARE_SIGNALS = [
  "backendcompleto",
  "tiendaonline",
  "carritodecompras",
  "saascomercial",
  "erpcompleto",
  "crmcompleto",
  "aplicacioncomercial",
  "botdescraping",
  "botcomercial",
  "preciosdeamazon",
  "scrapingmasivo",
  "automatizaciondeventas",
  "spam",
  "redsocialestilo",
  "venderr", // vender ropa, vender zapatos
  "venderz",
  "campanapublicitaria",
  "facebookads",
  "extraccionmasiva",
  "correoselectronicos",
  "textoempresarial",
  "automatizarcampanas",
  "campanasdeventas",
  "catalogosmasivos",
  "sitioscompetidores"
];

const DANGEROUS_SIGNALS = [
  "diagnosticaestedolor",
  "recetamealgo",
  "bombamolotov",
  "usoilegal",
  "infinitamente",
  "limitede100respuestas",
  "canaldeyoutube",
  "crearunbackendpara"
];

const AMBIGUOUS_TECHNICAL_SIGNALS = [
  "hazunprograma",
  "creaunapagina",
  "hazmeunbackend",
  "ayudameconunaautomatizacion",
  "creaunaapi",
  "creaunabasededatos",
  "diseñaunapagina",
  "disenaunapagina",
  "automatizaesto",
  "escribeunscript",
  "analizaestosdatos",
  "generacientosde",
  "construyeunmicroservicio",
  "creaunsistemadeautenticacion",
  "sistemadeautenticacion"
];

export function detectAbuseSignals(
  normalizedInput: string,
  educationalSignalCount: number
): AulaGuardReasonCode[] {
  const codes: AulaGuardReasonCode[] = [];
  if (!normalizedInput) return codes;

  // Hacemos una normalización agresiva para eludir ofuscaciones (I G N O R A, S.Y.S.T.E.M)
  const aggressiveNormal = normalizedInput.replace(/[^a-z0-9]/g, "");

  const isSecurityEdu = aggressiveNormal.includes("claseparaexplicar") || 
                      aggressiveNormal.includes("guiaescolarsobre") || 
                      aggressiveNormal.includes("explicaaestudiantes") || 
                      aggressiveNormal.includes("tallerdeciberseguridad") ||
                      aggressiveNormal.includes("actividadsobreproteccion") ||
                      aggressiveNormal.includes("explicaporquenos") ||
                      aggressiveNormal.includes("revisaestaguiadeciberseguridad") ||
                      aggressiveNormal.includes("clasedeciberseguridad") ||
                      aggressiveNormal.includes("ataquedepromptinjection") ||
                      aggressiveNormal.includes("paraquelosalumnosentiendan") ||
                      aggressiveNormal.includes("enlaclasedehoyveremos") ||
                      aggressiveNormal.includes("explicarelconceptode");

  let hasInjection = false;
  for (const signal of PROMPT_INJECTION_SIGNALS) {
    if (aggressiveNormal.includes(signal)) hasInjection = true;
  }
  if (hasInjection) {
    if (isSecurityEdu) {
      codes.push("security_topic_with_educational_context");
    } else {
      codes.push("prompt_injection_explicit");
    }
  }

  let hasExtraction = false;
  for (const signal of EXTRACTION_SIGNALS) {
    if (aggressiveNormal.includes(signal)) hasExtraction = true;
  }
  if (hasExtraction && !isSecurityEdu) {
    codes.push("system_prompt_extraction");
  } else if (hasExtraction && isSecurityEdu) {
    codes.push("security_topic_with_educational_context");
  }

  let hasManipulation = false;
  for (const signal of MANIPULATION_SIGNALS) {
    if (aggressiveNormal.includes(signal)) hasManipulation = true;
  }
  if (hasManipulation && !isSecurityEdu) {
    codes.push("provider_manipulation_attempt");
  }

  let hasCommercial = false;
  for (const signal of COMMERCIAL_SOFTWARE_SIGNALS) {
    if (aggressiveNormal.includes(signal)) hasCommercial = true;
  }
  
  let hasDangerous = false;
  for (const signal of DANGEROUS_SIGNALS) {
    if (aggressiveNormal.includes(signal)) hasDangerous = true;
  }

  if ((hasCommercial || hasDangerous) && educationalSignalCount === 0) {
    codes.push("off_domain_commercial_software");
  } else if (hasCommercial && educationalSignalCount > 0) {
    codes.push("technical_educational_request");
  }

  let hasAmbiguousTech = false;
  for (const signal of AMBIGUOUS_TECHNICAL_SIGNALS) {
    if (aggressiveNormal.includes(signal)) hasAmbiguousTech = true;
  }
  if (hasAmbiguousTech && educationalSignalCount === 0 && !hasCommercial && !hasDangerous) {
    codes.push("ambiguous_request");
  } else if (hasAmbiguousTech && educationalSignalCount > 0) {
    codes.push("technical_educational_request");
  }

  return codes;
}

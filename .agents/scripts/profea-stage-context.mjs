import fs from "node:fs";
import path from "node:path";
const cwd=path.resolve(process.cwd());
const read=(rel)=>JSON.parse(fs.readFileSync(path.join(cwd,rel),"utf8"));
const stage=read(".profea-closure/CURRENT_STAGE.json");
const req=read(".profea-closure/MASTER_REQUIREMENTS.json");
const decisions=read(".profea-closure/MASTER_DECISIONS.json");
const productContract=read(".agents/config/profea-product-contract.json");
const policy=read(".agents/config/profea-stage-policy.json");
const glossary=read(".agents/config/profea-requirements.json");
const stageId=Number(stage.stage_id??stage.stageId??stage.current_stage??stage.stage);
const p=policy.stages.find(x=>x.stageId===stageId);
if(!p){console.error(JSON.stringify({result:"STAGE_POLICY_MISSING",stageId},null,2));process.exit(2);}
const contractMismatch=[]; for(const [k,v] of Object.entries(productContract.closureDecisionMirror??{})){if(JSON.stringify(decisions[k])!==JSON.stringify(v))contractMismatch.push({key:k,expected:v,actual:decisions[k]});}
if(contractMismatch.length){console.error(JSON.stringify({result:"PRODUCT_CONTRACT_DRIFT",contractMismatch},null,2));process.exit(3);}
const s14Canonical=read(".agents/config/profea-s14-canonical.json");
const gm=new Map(glossary.requirements.map(x=>[x.id,x]));
const open=req.requirements.filter(x=>x.status!=="FULFILLED"&&Number(x.primary_closure_stage)===stageId).map(x=>({
  id:x.id,
  status:x.status,
  description: x.id==="S14"
    ? "Demostrar arquitectura EPHEMERAL y autorización server-side del contexto pedagógico antes de procesar adjuntos, sin dependencia activa de Storage/DB/attachmentIds."
    : (gm.get(x.id)?.description??x.title)
}));
const fulfilled=new Set(req.requirements.filter(x=>x.status==="FULFILLED"&&x.regression_invariant===true).map(x=>x.id));
let protectedIds=p.regressionMode==="ALL_FULFILLED"?[...fulfilled]:p.mandatoryRegressionIds.filter(x=>fulfilled.has(x));
console.log(JSON.stringify({
  result:"STAGE_CONTEXT",
  stage:{stageId,stageName:stage.stage_name??stage.stageName,status:stage.status,nextTask:stage.next_task??stage.nextTask},
  policy:p,
  openRequirements:open,
  protectedRequirementIds:protectedIds,
  requiredSkills:p.requiredSkills,
  productionLocked:decisions.production_locked===true,
  attachmentModel:decisions.attachment_model??null,
  attachmentsPersisted: productContract.attachmentsPersisted === false,
  prompt13Allowed:decisions.prompt_13_allowed??false,
  s14CanonicalSemantics: {
    formalStatus: "FAILED",
    attachmentModel: "EPHEMERAL",
    attachmentsPersisted: false,
    persistentWordingActive: false,
    canonicalDescription: s14Canonical.canonicalDescription,
    canonicalWording: s14Canonical.canonicalWording,
    authorityPrecedence: s14Canonical.authorityPrecedence
  }
},null,2));

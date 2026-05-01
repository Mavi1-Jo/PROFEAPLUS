# PROMPTS_SCHEMA — Contrato de outputs IA (v0.1)
Regla: los prompts deben devolver JSON estructurado, no texto suelto.

## style_profile.json — salida esperada
{
  "tone": "string",
  "formality": "low|medium|high",
  "common_phrases": ["string"],
  "structure": {
    "intro_style": "string",
    "body_style": "string",
    "closing_style": "string"
  },
  "dos": ["string"],
  "donts": ["string"]
}

## report.json — salida esperada
{
  "title": "string",
  "sections": [
    { "heading": "string", "content": "string" }
  ],
  "closing": "string",
  "suggested_edits": ["string"]
}

## grading.json — salida esperada
{
  "suggested_grade": "string",
  "justification": [
    { "criterion": "string", "evidence": "string", "score": "string" }
  ],
  "feedback_to_student": "string",
  "feedback_to_parent": "string",
  "risks_or_notes": ["string"]
}

## message.json — salida esperada
{
  "subject": "string",
  "body": "string",
  "tone": "formal|neutral|cercano",
  "call_to_action": "string"
}

## memory.json — salida esperada
{
  "strengths": ["string"],
  "improvements": ["string"],
  "evolution": "string",
  "action_plan": "string"
}

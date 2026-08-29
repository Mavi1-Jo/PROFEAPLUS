---
name: profea-verification
description: Verifica cambios de Profe A+ con pruebas focales, evidencia ligada al estado exacto y gates proporcionales antes de declarar terminado.
---
# Verification
1. Revisa delta/riesgo y ejecuta primero tests focales.
2. Añade types/lint/test:local/build según alcance y riesgo.
3. Registra comando, exit code y tail relevante.
4. Evidence solo vale para el contentHash exacto probado; si cambia el código, queda stale.
5. No borres tests, relajes asserts, introduzcas skip/only/todo o escondas errores.
6. En Decision Loop, el controller ejecuta la verificación oficial y el Evaluador es independiente del Ejecutor.
7. No declarar DONE por narrativa: exige evidence + evaluación.

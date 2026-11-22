# Evidence-grounded AI findings

## Goal
Add an optional in-app analysis that interprets biomarkers from the user's uploaded proteomics dataset, using only measurements and evidence extracted from that file.

## Work
- Add an AI findings view to the dashboard, showing the cohort/data coverage, key findings, evidence for each finding, and limitations; distinguish real uploads from the built-in sample and do not present sample data as user results.
- Send a compact, bounded summary of parsed rows and measured statistics for interpretation; do not send the original archive or sample-level measurements. Require the model to cite supplied gene-level values and avoid unsupported mechanisms, external-study claims, causal or clinical conclusions.
- Run the model call server-side through Lovable Cloud and AI Gateway; handle loading and service errors visibly and allow a user to start a fresh analysis.
- Preserve the existing deterministic charts and scoring. Fix only the current dashboard type errors that prevent the app from building, then add focused tests for evidence selection/limits and demo-data handling.

## Technical details
Use a TanStack Start server function and the Lovable AI Gateway's Responses API with the default supported OpenAI model, streamed server-side and returned as a structured result. Keep the gateway key server-only. No persistence or external research lookup is in scope.

# Frontend Protocol Contracts

## Activation Gate

Use this profile only when the repository already owns an OpenAPI/generated-client
pipeline or the task explicitly requests establishing one. Ordinary HTTP callers may
keep the repository's native client/types and focused contract tests; do not add
OpenAPI merely because REST is present.
When inactive, report generated-contract checks `Not applicable`.

## Consumer Boundary

Read [shared OpenAPI governance](../../../repository/shared/openapi-contract-governance.md) when the profile is
active. The frontend consumes the accepted/generated wire authority; it does not decide
missing backend security, validation, error, or conditional-schema semantics.

When active, consume repository-owned TypeScript client/types generated from the
normalized OpenAPI artifact. Frontend code must not depend on backend language or
framework annotations.

Record:

- service and bounded feature;
- code-first or contract-first authority selected upstream;
- contract state (`draft` or `authoritative`), accepted version/content hash when
  authoritative, and the backend/contract owner role;
- baseline OpenAPI artifact and operation reference;
- generator name/version and exact clean-generation command;
- generated client/type paths and representative consumers;
- manual DTOs in the touched chain and their disposition.

## Implementation Rules

- Use generated request, response, error, and operation shapes through the existing
  client abstraction.
- Preserve optional versus nullable fields, enums, IDs, date/time, money, pagination,
  headers/auth, status codes, validation errors, business errors, and compatibility.
- Preserve whether each value belongs in path, query, header, JSON body, multipart
  body, or response; never infer a request body from POST alone.
- Do not copy an endpoint path, DTO, or error union into frontend source when the
  generated client owns it.
- Do not infer a missing response schema, envelope, permission, or error from a page
  component or legacy Markdown. Report the contract gap to the backend/contract owner.
- Keep Axios/fetch wrappers, page state, messages, retry behavior, and empty/error UI
  outside OpenAPI; they consume the wire contract but do not define it.
- Keep loading, success, empty, unauthenticated/unauthorized, validation/business
  error, and retry states aligned with the approved product behavior.

## Verification

1. Clean-regenerate the client and verify no unexplained drift.
2. Verify representative adapters preserve method/path and parameter/body location,
   then run frontend typecheck and focused tests from repository commands. Select any
   necessary build through the [validation boundary](checklist.md#validation); keep
   build, runtime and release evidence separate.
3. When live web evidence is required and already authorized, the browser operator owns
   opening the documented page and reading the real consumer through loading, success,
   and error; the frontend implementer consumes and reports that result.
4. Require clean-state CI reproduction for generation, contract validation,
   compatibility, client, backend tests, and frontend gates when in scope.

Keep contract authority separate from verification: owner acceptance can make a
contract authoritative before implementation, while structure, backend conformance,
frontend consumption, runtime, gateway, deployment, and production remain independent
evidence dimensions. Mark unavailable profile gates `Not verified`. When the profile does not apply,
report `Not applicable` and validate the repository-native client boundary instead.

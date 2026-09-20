# Test Strategy

## Unit Tests

- Role permission checks for Admin and Reviewer actions.
- Coordinate validation for header, horizontal crop, source columns, and record regions.
- AI response schema validation, including record-count mismatch warnings.
- Page and record status transitions.
- Single active Reviewer assignment per record.
- Immutable version snapshot creation at required workflow events.
- Approved-example eligibility rules.
- Approved-only export field selection.
- Spreadsheet formula-injection escaping.
- Deterministic preview object-path generation.

## Integration Tests

- Admin creates project, register, volume, and page metadata.
- Admin uploads a supported page image and original metadata is stored.
- Admin saves header, column, and record boundaries.
- Preview generation creates one page-specific header crop and one crop per record.
- Admin starts a mock one-page, one-model processing run.
- Parsed mock records prefill standard marriage fields without approval.
- Admin assigns a whole page to one Reviewer.
- Reviewer edits, marks uncertainty, adds a suggestion, saves draft, and submits.
- Admin requests changes, Reviewer resubmits, and Admin approves.
- Approved record appears in `.xlsx` export; reopened record is excluded.
- Revoked Reviewer cannot access previously assigned work, while their history remains.

## End-To-End Tests

Use Playwright against the deployed or local app:

1. Admin sign-in.
2. Create project hierarchy.
3. Upload the supplied sample marriage-register image.
4. Define page-specific header and multiple marriage-record regions.
5. Generate previews and verify header and selected record are aligned.
6. Run mock AI processing.
7. Assign page to Reviewer.
8. Reviewer edits a field and submits.
9. Admin approves one record.
10. Export approved records.
11. Open the Source Record link and verify the correct header and record are shown.

## Security Tests

- Reviewer cannot call processing endpoints.
- Reviewer cannot access another assignment or issue preview access for it.
- Reviewer cannot export.
- Revoked account loses access.
- Provider credentials and signed URLs never appear in browser API responses.
- Direct object IDs do not bypass backend authorisation.

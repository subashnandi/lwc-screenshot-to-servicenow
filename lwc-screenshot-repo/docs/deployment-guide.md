# Deployment Guide

## Prerequisites

- Salesforce org with Lightning Experience enabled
- ServiceNow instance with REST API access
- Salesforce CLI (sf) installed
- ServiceNow admin credentials for Named Credential setup

## Step 1 — Configure Named Credential

In Salesforce Setup → Security → Named Credentials, create:

- Label: ServiceNow Integration
- Name: ServiceNow_Integration  
- URL: https://your-instance.service-now.com
- Identity Type: Named Principal
- Authentication Protocol: Basic (or OAuth 2.0 if your ServiceNow uses it)
- Username: [ServiceNow API user]
- Password: [ServiceNow API password]

## Step 2 — Deploy Apex and LWC

```bash
sf deploy metadata \
  --source-dir force-app/ \
  --target-org your-org-alias \
  --test-level RunLocalTests
```

Verify Apex test coverage is 90%+.

## Step 3 — Add to Utility Bar

1. Go to Setup → App Manager
2. Edit the Lightning App where loan officers work
3. Click "Utility Items (Desktop Only)"
4. Click "Add Utility Item"
5. Search for "screenshotReporter"
6. Configure:
   - Label: Report an Issue
   - Icon: bug
   - Panel Width: 340
   - Panel Height: 480
   - Start automatically: false
7. Save and activate

## Step 4 — Test

1. Open the app and click the utility bar icon
2. The component should load and show the "Report an Issue" panel
3. Navigate to a Deal or Account record
4. Click "Capture & Report"
5. Verify: ContentVersion created in Salesforce Files
6. Verify: ContentDocumentLink attached to the current record
7. Verify: ServiceNow incident created with all fields populated
8. Verify: Screenshot attached to ServiceNow incident

## Step 5 — Verify cross-object behaviour

Test on each supported object type:
- Account record → utility bar capture → verify record ID in ServiceNow ticket
- Deal record (custom object) → same verification
- Facility record → same verification
- Collateral record → same verification
- App home page (no record) → verify graceful handling of empty recordId

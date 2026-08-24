# Salesforce → ServiceNow Field Mapping

This document shows how each of the 30+ ServiceNow incident fields
is populated automatically from Salesforce context.

| ServiceNow Field | Source | Value |
|---|---|---|
| short_description | Constructed | "Salesforce Error Report — {ObjectApiName}: {UserDescription}" |
| description | Constructed | Multi-line block with all context |
| caller_id | @salesforce/user/Email | Running user's email — ServiceNow looks up the user record |
| category | Static | "Software" |
| subcategory | Static | "Salesforce CRM" |
| impact | Static | "2" (Medium) — configurable |
| urgency | Static | "2" (Medium) — configurable |
| priority | Static | "3" (Moderate) — auto-calculated by ServiceNow |
| state | Static | "1" (New) |
| u_salesforce_record_id | CurrentPageReference | The record ID of the current page |
| u_salesforce_object | CurrentPageReference | Object API name (Account, Case, Deal__c, etc.) |
| u_salesforce_user_id | @salesforce/user/Id | Salesforce User ID |
| u_salesforce_user_name | @salesforce/user/Name | Full name |
| u_salesforce_user_email | @salesforce/user/Email | Email address |
| u_salesforce_dept | @salesforce/user/Department | User's department |
| u_salesforce_page_url | window.location.href | Full URL of current page |
| u_salesforce_page_type | CurrentPageReference.type | Page type (standard__recordPage, etc.) |
| u_captured_timestamp | new Date().toISOString() | Exact timestamp of capture |
| u_environment | System.URL.getOrgDomainUrl() | Org URL (identifies prod vs sandbox) |
| u_screenshot_doc_id | ContentVersion.ContentDocumentId | Links to the screenshot file |
| u_reporting_method | Static | "Automated LWC Screenshot Reporter" |

## Configuring Custom Fields

The u_ prefixed fields are custom fields in ServiceNow. To add them:

1. In ServiceNow, go to System Definition → Tables → incident
2. Add a new field for each u_ field in the mapping above
3. Set the field type to String for all text fields, DateTime for timestamp
4. Update the buildServiceNowPayload() method in ScreenshotCaseController.cls
   if your custom field API names differ

## Making the Mapping Declarative

For production, consider moving the field mapping to a Custom Metadata Type
(CMDT) record. This allows administrators to update the ServiceNow field
mapping without a code deployment.

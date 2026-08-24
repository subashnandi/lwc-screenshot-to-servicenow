/**
 * ScreenshotCaseController
 *
 * Apex controller for the screenshotReporter LWC component.
 *
 * Responsibilities:
 * 1. Receive screenshot (base64) and page context JSON from LWC
 * 2. Create a ContentVersion record (stores screenshot as a file)
 * 3. Create a ContentDocumentLink (attaches file to current Salesforce record)
 * 4. Map Salesforce context to ServiceNow incident fields
 * 5. Call ServiceNow REST API via Named Credential
 * 6. Return ServiceNow ticket number to LWC
 *
 * Security note: runs WITH sharing — respects the running user's
 * record access. The user can only attach files to records they can see.
 *
 * @author  Subash Chander Bose Nandi
 * @version 1.0
 */
public with sharing class ScreenshotCaseController {

    /**
     * Context payload from the LWC component.
     * Deserialised from JSON string passed by screenshotReporter.js
     */
    public class ScreenshotContext {
        public String screenshotBase64;
        public String recordId;
        public String objectApiName;
        public String pageType;
        public String userId;
        public String userName;
        public String userEmail;
        public String userDepartment;
        public String userDescription;
        public String capturedAt;
        public String pageUrl;
    }

    /**
     * Result returned to LWC after ticket creation.
     */
    public class TicketResult {
        @AuraEnabled public Boolean success;
        @AuraEnabled public String  ticketNumber;
        @AuraEnabled public String  contentVersionId;
        @AuraEnabled public String  errorMessage;
    }

    @AuraEnabled
    public static TicketResult createServiceNowTicket(String contextJSON) {

        TicketResult result = new TicketResult();

        try {
            // Step 1: Deserialise the context payload
            ScreenshotContext ctx = (ScreenshotContext) JSON.deserialize(
                contextJSON, ScreenshotContext.class
            );

            // Step 2: Create ContentVersion (screenshot file)
            ContentVersion cv = new ContentVersion();
            cv.Title           = 'Incident_Screenshot_' + Datetime.now().format('yyyyMMdd_HHmmss');
            cv.PathOnClient    = cv.Title + '.png';
            cv.VersionData     = EncodingUtil.base64Decode(ctx.screenshotBase64);
            cv.IsMajorVersion  = true;
            // ContentOrigin H = Chatter (allows attachment to any record)
            cv.ContentOrigin   = 'H';
            insert cv;

            result.contentVersionId = cv.Id;

            // Step 3: Get the ContentDocumentId from the inserted ContentVersion
            ContentVersion insertedCV = [
                SELECT ContentDocumentId FROM ContentVersion WHERE Id = :cv.Id LIMIT 1
            ];

            // Step 4: Attach to the current Salesforce record (if on a record page)
            if (String.isNotBlank(ctx.recordId)) {
                ContentDocumentLink cdl = new ContentDocumentLink();
                cdl.ContentDocumentId = insertedCV.ContentDocumentId;
                cdl.LinkedEntityId    = ctx.recordId;
                cdl.ShareType         = 'V'; // Viewer permission
                cdl.Visibility        = 'AllUsers';
                insert cdl;
            }

            // Step 5: Build ServiceNow incident payload
            // Field mapping: Salesforce context → ServiceNow fields
            // Adjust field API names to match your ServiceNow instance schema
            Map<String, Object> serviceNowPayload = buildServiceNowPayload(ctx, insertedCV.ContentDocumentId);

            // Step 6: Call ServiceNow REST API via Named Credential
            // Named Credential: ServiceNow_Integration (configured in Setup)
            // Keeps auth credentials out of code and passes security review
            HttpRequest req = new HttpRequest();
            req.setEndpoint('callout:ServiceNow_Integration/api/now/table/incident');
            req.setMethod('POST');
            req.setHeader('Content-Type', 'application/json');
            req.setHeader('Accept', 'application/json');
            req.setBody(JSON.serialize(serviceNowPayload));
            req.setTimeout(30000); // 30 second timeout

            Http http = new Http();
            HttpResponse res = http.send(req);

            if (res.getStatusCode() == 201) {
                // Parse the ServiceNow response to get the ticket number
                Map<String, Object> responseBody = (Map<String, Object>) JSON.deserializeUntyped(res.getBody());
                Map<String, Object> resultMap    = (Map<String, Object>) responseBody.get('result');

                result.success      = true;
                result.ticketNumber = (String) resultMap.get('number');

            } else {
                result.success      = false;
                result.errorMessage = 'ServiceNow API returned status ' + res.getStatusCode()
                                    + ': ' + res.getBody();
            }

        } catch (Exception e) {
            result.success      = false;
            result.errorMessage = e.getMessage();
            System.debug(LoggingLevel.ERROR,
                'ScreenshotCaseController error: ' + e.getMessage()
                + ' | Stack: ' + e.getStackTraceString()
            );
        }

        return result;
    }

    /**
     * Maps Salesforce context to ServiceNow incident field schema.
     * This is the key to the 30-field auto-population.
     *
     * Field names prefixed with 'u_' are custom fields — adjust to match
     * your ServiceNow instance's custom field API names.
     */
    private static Map<String, Object> buildServiceNowPayload(
        ScreenshotContext ctx,
        String contentDocumentId
    ) {
        Map<String, Object> payload = new Map<String, Object>();

        // ── Standard ServiceNow incident fields ──────────────────────
        payload.put('short_description',
            'Salesforce Error Report — ' + ctx.objectApiName
            + (String.isNotBlank(ctx.userDescription) ? ': ' + ctx.userDescription : '')
        );

        payload.put('description',
            'Automated incident report from Salesforce.

'
            + 'Reported by: '    + ctx.userName + ' (' + ctx.userEmail + ')
'
            + 'Department: '     + (ctx.userDepartment ?? 'Not specified') + '
'
            + 'Salesforce URL: ' + ctx.pageUrl + '
'
            + 'Record ID: '      + ctx.recordId + '
'
            + 'Object: '         + ctx.objectApiName + '
'
            + 'Captured at: '    + ctx.capturedAt + '

'
            + 'User description: ' + (ctx.userDescription ?? 'None provided')
        );

        payload.put('caller_id',    ctx.userEmail);    // ServiceNow user lookup by email
        payload.put('category',     'Software');
        payload.put('subcategory',  'Salesforce CRM');
        payload.put('impact',       '2');              // Medium impact
        payload.put('urgency',      '2');              // Medium urgency
        payload.put('priority',     '3');              // Moderate priority
        payload.put('state',        '1');              // New

        // ── Custom fields (u_ prefix = custom in ServiceNow) ─────────
        // Adjust these field names to match your ServiceNow instance
        payload.put('u_salesforce_record_id',   ctx.recordId);
        payload.put('u_salesforce_object',      ctx.objectApiName);
        payload.put('u_salesforce_user_id',     ctx.userId);
        payload.put('u_salesforce_user_email',  ctx.userEmail);
        payload.put('u_salesforce_dept',        ctx.userDepartment);
        payload.put('u_salesforce_page_url',    ctx.pageUrl);
        payload.put('u_salesforce_page_type',   ctx.pageType);
        payload.put('u_captured_timestamp',     ctx.capturedAt);
        payload.put('u_environment',            [System.URL.getOrgDomainUrl().toExternalForm()]);
        payload.put('u_screenshot_doc_id',      contentDocumentId);
        payload.put('u_reporting_method',       'Automated LWC Screenshot Reporter');

        return payload;
    }
}

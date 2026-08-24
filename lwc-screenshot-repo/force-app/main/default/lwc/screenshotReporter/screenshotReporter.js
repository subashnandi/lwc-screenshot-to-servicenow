/**
 * screenshotReporter.js
 *
 * Main LWC controller for the screenshot-to-ServiceNow utility bar component.
 *
 * Flow:
 * 1. User clicks "Capture & Report"
 * 2. domWalker.js renders the current page onto an HTML Canvas
 * 3. Canvas is converted to a base64 PNG blob
 * 4. Apex controller receives: screenshot blob + current page context + user description
 * 5. Apex creates ContentVersion (screenshot), ContentDocumentLink (attaches to record),
 *    and calls ServiceNow REST API via Named Credential
 * 6. ServiceNow ticket number returned and displayed to user
 *
 * Key constraint: ZERO external libraries.
 * Bank security policy blocks external JS. LWS sandbox restricts external DOM access.
 * All rendering uses native Canvas 2D API only.
 *
 * @author  Subash Chander Bose Nandi
 * @version 1.0
 */
import { LightningElement, wire, track } from 'lwc';
import { CurrentPageReference } from 'lightning/navigation';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import userId        from '@salesforce/user/Id';
import userName      from '@salesforce/user/Name';
import userEmail     from '@salesforce/user/Email';
import userDept      from '@salesforce/user/Department';
import createTicket  from '@salesforce/apex/ScreenshotCaseController.createServiceNowTicket';
import { walkDomToCanvas } from './domWalker';

export default class ScreenshotReporter extends LightningElement {

    // ── Reactive state ──────────────────────────────────────────────
    @track isProcessing   = false;
    @track isSuccess      = false;
    @track hasError       = false;
    @track processingMessage = 'Capturing screenshot...';
    @track serviceNowTicketNumber = '';
    @track errorMessage   = '';
    @track userDescription = '';

    // ── User context (from @salesforce/user imports) ─────────────────
    currentUserId    = userId;
    currentUserName  = userName;
    currentUserEmail = userEmail;
    currentUserDept  = userDept;

    // ── Page context (from CurrentPageReference wire) ─────────────────
    currentRecordId    = '';
    currentObjectName  = '';
    currentPageType    = '';

    @wire(CurrentPageReference)
    handlePageRef(pageRef) {
        if (pageRef) {
            // Utility bar components use CurrentPageReference to get the
            // record the user is currently viewing — even though the
            // component itself is not bound to a record page
            this.currentRecordId   = pageRef?.state?.recordId   || '';
            this.currentObjectName = pageRef?.attributes?.objectApiName || '';
            this.currentPageType   = pageRef?.type || '';
        }
    }

    // ── Event handlers ──────────────────────────────────────────────
    handleDescriptionChange(event) {
        this.userDescription = event.detail.value;
    }

    async handleCapture() {
        this.isProcessing = true;
        this.isSuccess    = false;
        this.hasError     = false;

        try {
            // Step 1: Capture the current page as a Canvas image
            // walkDomToCanvas traverses the document DOM, renders visible
            // elements onto an HTMLCanvasElement using Canvas 2D API only.
            this.processingMessage = 'Capturing screenshot...';
            const canvas = await walkDomToCanvas(document.body);

            // Step 2: Convert canvas to base64 PNG
            // toDataURL is a native Canvas API — no external dependency
            const screenshotBase64 = canvas.toDataURL('image/png').split(',')[1];

            // Step 3: Build the context payload for Apex
            this.processingMessage = 'Creating ServiceNow ticket...';
            const contextPayload = {
                screenshotBase64,
                recordId       : this.currentRecordId,
                objectApiName  : this.currentObjectName,
                pageType       : this.currentPageType,
                userId         : this.currentUserId,
                userName       : this.currentUserName,
                userEmail      : this.currentUserEmail,
                userDepartment : this.currentUserDept,
                userDescription: this.userDescription,
                capturedAt     : new Date().toISOString(),
                pageUrl        : window.location.href,
            };

            // Step 4: Call Apex controller
            // Apex handles: ContentVersion creation, ContentDocumentLink,
            // ServiceNow field mapping, and REST API callout via Named Credential
            const result = await createTicket({ contextJSON: JSON.stringify(contextPayload) });

            // Step 5: Show success
            this.serviceNowTicketNumber = result.ticketNumber;
            this.isProcessing = false;
            this.isSuccess    = true;

        } catch (error) {
            this.isProcessing = false;
            this.hasError     = true;
            this.errorMessage = error?.body?.message || error?.message || 'An unexpected error occurred.';

            // Log for debugging — in production, consider writing to a
            // custom Exception_Log__c object for monitoring
            console.error('ScreenshotReporter error:', error);
        }
    }

    handleReset() {
        this.isProcessing    = false;
        this.isSuccess       = false;
        this.hasError        = false;
        this.userDescription = '';
        this.errorMessage    = '';
        this.serviceNowTicketNumber = '';
    }
}

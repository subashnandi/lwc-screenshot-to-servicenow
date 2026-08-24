# LWC Screenshot to ServiceNow

> Companion repository for the LinkedIn article:
> **"Why I Had to Build a Screenshot Tool From Scratch Inside Salesforce LWC — and Wire It to ServiceNow in 15 Seconds"**

---

## The Problem This Solves

Loan officers at a regulated financial institution needed a way to report Salesforce errors without:
- Leaving Salesforce to log into ServiceNow
- Manually filling out 30+ incident fields
- Capturing and attaching screenshots manually

This LWC component, placed in the Salesforce utility bar, reduces that workflow from 15 minutes to 15 seconds.

---

## Architecture Overview

```
User clicks utility bar icon
          │
          ▼
[LWC Component]
  │  Canvas 2D DOM walker captures screenshot (no external libraries)
  │  CurrentPageReference wire gets record context
  │  @salesforce/user gets user context
          │
          ▼
[Apex Controller: ScreenshotCaseController]
  │  Maps Salesforce context → 30+ ServiceNow fields
  │  Creates ContentVersion (screenshot attachment)
  │  Creates ContentDocumentLink (attaches to current record)
  │  Calls ServiceNow REST API via Named Credential
          │
          ▼
[ServiceNow REST API]
  │  Incident created with all fields pre-populated
  │  Screenshot attached to incident
          │
          ▼
[Confirmation returned to user]
```

---

## Repository Structure

```
lwc-screenshot-to-servicenow/
├── README.md
├── force-app/
│   └── main/
│       └── default/
│           ├── lwc/
│           │   └── screenshotReporter/
│           │       ├── screenshotReporter.html
│           │       ├── screenshotReporter.js          # Main LWC component
│           │       ├── screenshotReporter.js-meta.xml # Utility bar target
│           │       └── domWalker.js                   # Canvas 2D renderer
│           └── classes/
│               ├── ScreenshotCaseController.cls       # Apex controller
│               └── ScreenshotCaseControllerTest.cls   # Test class
├── docs/
│   ├── canvas-2d-approach.md     # Why no html2canvas + implementation notes
│   ├── servicenow-field-map.md   # Salesforce → ServiceNow field mapping
│   └── deployment-guide.md      # Setup and Named Credential configuration
└── named-credentials/
    └── ServiceNow_Integration.namedCredential-meta.xml
```

---

## Key Design Decisions

### Why Native Canvas 2D (not html2canvas)

Three reasons eliminated html2canvas in this environment:

1. **Bank security policy** blocks external JavaScript libraries from loading
2. **LWS sandbox** restricts DOM access patterns that html2canvas relies on
3. **CSP headers** in Salesforce orgs with strict security settings block external script sources

The native Canvas 2D DOM walker uses only browser-native APIs (`getComputedStyle`, `getBoundingClientRect`, `fillText`, `fillRect`) which are fully permitted within LWS.

### Why Utility Bar placement

The utility bar is the only Salesforce placement that:
- Persists across all record types without reconfiguration
- Remains visible during error states (when the page may be partially broken)
- Provides access without navigating away from the error context

### Why Named Credential for ServiceNow

- Keeps authentication credentials out of Apex code and LWC
- Ensures outbound calls pass through Salesforce network controls
- Makes the integration auditable for security reviews
- Allows credential rotation without code changes

---

## Disclaimer

All code is pseudocode for architectural illustration. No proprietary employer code is included. Production implementations require security review by your organisation's security and compliance teams.

---

## Author

**Subash Chander Bose Nandi**
Technical Architect | 12x Salesforce Certified | Agentforce Specialist | Enterprise Financial Services CRM

[LinkedIn](https://linkedin.com/in/subash-chander-bose-nandi-308b762a) | [Trailblazer](https://salesforce.com/trailblazer/uzr7gxgeff0eqdi6sh)

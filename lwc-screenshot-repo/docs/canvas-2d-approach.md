# Why Canvas 2D Instead of html2canvas

## The Standard Approach That Didn't Work

Every LWC screenshot tutorial reaches for html2canvas. It is the de facto
standard for DOM-to-image rendering in web applications.

Three separate constraints eliminated it in this environment:

### Constraint 1: Bank Security Policy

The institution's security infrastructure blocks all external JavaScript libraries
from loading. html2canvas must be imported — either via CDN or bundled into
the LWC component. CDN loading is blocked by network policy. Bundling an
external library into an LWC component requires approval through a formal
security review process that would take months and likely be rejected.

### Constraint 2: LWS (Lightning Web Security) Sandbox

Salesforce introduced Lightning Web Security (LWS) to replace Lightning
Locker Service. LWS sandboxes LWC components and restricts the DOM access
patterns that html2canvas relies on.

Specifically, html2canvas attempts to:
- Access document.body directly from within the component context
- Read computed styles from elements outside its own shadow DOM
- Clone DOM nodes for rendering

LWS restricts all three of these patterns for third-party libraries running
inside the sandbox. Even when html2canvas loads successfully, it produces
blank or broken output in strict LWS environments.

### Constraint 3: CSP Headers

Salesforce orgs with strict Content Security Policy headers restrict which
script sources can be executed. An external library not explicitly whitelisted
in the CSP will be blocked at execution.

## The Native Canvas 2D Solution

The domWalker.js implementation uses only browser-native APIs:

| API used | LWS permitted | Purpose |
|---|---|---|
| getBoundingClientRect() | Yes | Element position |
| getComputedStyle() | Yes | Element appearance |
| canvas.getContext('2d') | Yes | Canvas renderer |
| ctx.fillRect() | Yes | Background rendering |
| ctx.fillText() | Yes | Text rendering |
| ctx.strokeRect() | Yes | Border rendering |
| ctx.drawImage() | Yes | Image rendering |
| canvas.toDataURL() | Yes | PNG export |

All of these are native browser APIs available in the LWS context.
No external library loading, no CDN, no security review required.

## Known Limitations

- **SVG icons**: render as placeholder boxes. Salesforce Lightning icons
  are SVG-based. Workaround: render icon name as text fallback.
  
- **Complex gradients**: approximate to solid colours. Impact is minimal
  for incident screenshots — content readability is preserved.
  
- **Cross-origin iframes**: skipped entirely (browser security requirement).
  Not applicable for the Salesforce UI context.
  
- **Shadow DOM depth**: LWS restricts access to some deeply nested component
  shadow roots. Most top-level Salesforce UI elements render correctly.

## Why These Limitations Are Acceptable

The screenshot's purpose is incident reporting — the support team needs to
see the error message, the record context, and the general state of the UI.
They do not need pixel-perfect reproduction. The Canvas 2D approach produces
screenshots that are fully readable and actionable for support purposes.

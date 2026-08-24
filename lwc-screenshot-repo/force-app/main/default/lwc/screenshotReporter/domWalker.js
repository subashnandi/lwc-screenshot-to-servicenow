/**
 * domWalker.js
 *
 * Pure Canvas 2D DOM-to-image renderer for LWC.
 * Zero external dependencies — uses only browser-native APIs.
 *
 * Why not html2canvas?
 * 1. Bank security policy blocks all external JavaScript libraries
 * 2. LWS (Lightning Web Security) sandbox restricts DOM access patterns
 *    that html2canvas relies on for cross-component rendering
 * 3. CSP headers in strict Salesforce orgs block external script sources
 *
 * Approach:
 * Walk the DOM tree depth-first. For each visible element, use
 * getBoundingClientRect() for position and getComputedStyle() for
 * appearance. Render each element onto an HTMLCanvasElement using
 * Canvas 2D API primitives: fillRect, fillText, strokeRect.
 *
 * Known limitations (acceptable for incident reporting use case):
 * - SVG icons render as placeholder boxes (font icons render correctly)
 * - Complex CSS gradients approximate to solid colours
 * - Embedded iframes are skipped (cross-origin security restriction)
 * - Canvas and WebGL elements are skipped
 *
 * @author  Subash Chander Bose Nandi
 * @version 1.0
 */

/**
 * Entry point. Returns a Promise resolving to an HTMLCanvasElement
 * containing a rendered approximation of the current page.
 *
 * @param {HTMLElement} rootElement - Usually document.body
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function walkDomToCanvas(rootElement) {

    const canvas  = document.createElement('canvas');
    const ctx     = canvas.getContext('2d');

    // Set canvas dimensions to the full page size (not just viewport)
    canvas.width  = Math.max(document.body.scrollWidth,  window.innerWidth);
    canvas.height = Math.max(document.body.scrollHeight, window.innerHeight);

    // Fill background white — prevents transparent areas in PNG output
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Walk the DOM tree and render each element
    await renderElement(ctx, rootElement, window.scrollX, window.scrollY);

    return canvas;
}

/**
 * Recursively renders an element and its children onto the canvas context.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {Element} element
 * @param {number} scrollX - Current horizontal scroll offset
 * @param {number} scrollY - Current vertical scroll offset
 */
async function renderElement(ctx, element, scrollX, scrollY) {

    if (!element || !element.getBoundingClientRect) return;

    const rect   = element.getBoundingClientRect();
    const styles = window.getComputedStyle(element);

    // Skip invisible elements
    if (styles.display === 'none' || styles.visibility === 'hidden' || styles.opacity === '0') return;
    if (rect.width === 0 || rect.height === 0) return;

    // Absolute position on canvas accounts for scroll offset
    const x = rect.left + scrollX;
    const y = rect.top  + scrollY;
    const w = rect.width;
    const h = rect.height;

    // ── Render background ────────────────────────────────────────────
    const bgColor = styles.backgroundColor;
    if (bgColor && bgColor !== 'rgba(0, 0, 0, 0)' && bgColor !== 'transparent') {
        ctx.fillStyle = bgColor;
        // Approximate border-radius — Canvas 2D has no native border-radius fillRect
        const radius = parseFloat(styles.borderRadius) || 0;
        if (radius > 0) {
            roundRect(ctx, x, y, w, h, radius);
            ctx.fill();
        } else {
            ctx.fillRect(x, y, w, h);
        }
    }

    // ── Render border ─────────────────────────────────────────────────
    const borderWidth = parseFloat(styles.borderWidth) || 0;
    if (borderWidth > 0 && styles.borderStyle !== 'none') {
        ctx.strokeStyle = styles.borderColor || '#000000';
        ctx.lineWidth   = borderWidth;
        ctx.strokeRect(x + borderWidth/2, y + borderWidth/2, w - borderWidth, h - borderWidth);
    }

    // ── Render text content ───────────────────────────────────────────
    // Only render text nodes directly inside this element (not descendants)
    // Prevents double-rendering of text that will be handled by child elements
    for (const child of element.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
            const text = child.textContent?.trim();
            if (text) {
                const fontSize   = styles.fontSize   || '14px';
                const fontFamily = styles.fontFamily || 'sans-serif';
                const fontWeight = styles.fontWeight || 'normal';
                const color      = styles.color      || '#000000';

                ctx.fillStyle = color;
                ctx.font      = `${fontWeight} ${fontSize} ${fontFamily}`;
                ctx.textBaseline = 'top';

                // Clip text to element bounds — prevents overflow onto adjacent elements
                ctx.save();
                ctx.rect(x, y, w, h);
                ctx.clip();
                ctx.fillText(text, x + parseFloat(styles.paddingLeft || 0), y + parseFloat(styles.paddingTop || 0));
                ctx.restore();
            }
        }
    }

    // ── Render images ─────────────────────────────────────────────────
    if (element.tagName === 'IMG' && element.src) {
        try {
            // Only render same-origin images — cross-origin images taint the canvas
            // and prevent toDataURL() from working (security restriction)
            const imgUrl = new URL(element.src);
            if (imgUrl.origin === window.location.origin) {
                await new Promise((resolve) => {
                    const img = new Image();
                    img.onload  = () => { ctx.drawImage(img, x, y, w, h); resolve(); };
                    img.onerror = () => resolve(); // Silently skip failed images
                    img.src = element.src;
                });
            } else {
                // Cross-origin: render a placeholder box with the alt text
                ctx.fillStyle = '#E8E8E8';
                ctx.fillRect(x, y, w, h);
                ctx.fillStyle = '#888888';
                ctx.font = '12px sans-serif';
                ctx.fillText(element.alt || '[image]', x + 4, y + 4);
            }
        } catch (e) {
            // URL parsing failed — skip this image
        }
    }

    // ── Recurse into children ─────────────────────────────────────────
    // Handle both regular DOM children and shadow DOM (LWC components)
    const children = [
        ...Array.from(element.children || []),
        // Attempt shadow DOM access — LWS may restrict this on some components
        // Falls back gracefully if shadowRoot is null or closed
        ...Array.from(element.shadowRoot?.children || []),
    ];

    for (const child of children) {
        await renderElement(ctx, child, scrollX, scrollY);
    }
}

/**
 * Helper: draws a rounded rectangle path on the canvas context.
 * Canvas 2D does not have a native roundRect in all browser versions.
 */
function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y,     x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x,     y + h, x,     y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x,     y,     x + r, y);
    ctx.closePath();
}

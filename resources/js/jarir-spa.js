/**
 * JarirSpa — Universal SPA Engine
 * A lightning-fast, zero-reload SPA engine for any PHP framework.
 *
 * Fixes & Features (Updated: 2026-06-15T17:16:00+06:00):
 *  - Inline script execution after DOM swap
 *  - CSS scoping: old page styles removed, new ones injected
 *  - Loading progress bar (configurable)
 *  - Page transition animations (configurable)
 *  - HTML mode now extracts styles & scripts from parsed document
 *  - Meta tag updates on navigation
 */
class JarirSpa {
    constructor(options = {}) {
        // mode: 'json' (backend sends JSON via Output Buffering) or 'html' (pure client-side HTML parsing)
        this.mode = options.mode || 'html';
        this.contentSelector = options.contentSelector || '[data-spa-content]';

        // Configurable features — Updated: 2026-06-15T17:16:00+06:00
        this.progressBar = options.progressBar !== false;           // default: true
        this.transition = options.transition !== false;             // default: true
        this.transitionDuration = options.transitionDuration || 200; // ms
        this.progressBarColor = options.progressBarColor || 'linear-gradient(90deg, #4f46e5, #06b6d4)';

        this.contentEl = document.querySelector(this.contentSelector);
        if (!this.contentEl || !window.history || !window.fetch) {
            console.warn("JarirSpa: Browser unsupported or content container not found.");
            return;
        }

        this.navigating = false;
        this.prefetchPromises = {};
        this.prefetchTimer = null;
        this.requestController = null;
        this._progressEl = null;        // progress bar DOM element
        this._injectedStyles = [];      // track page-specific style elements for cleanup

        this._injectProgressBarCSS();
        this.init();
    }

    init() {
        history.replaceState({ url: window.location.href }, '', window.location.href);
        this.updateActiveNav();

        document.addEventListener('click', (event) => {
            let link = event.target.closest('a[href]');
            if (!this.shouldHandleClick(event, link)) return;
            event.preventDefault();
            this.navigateTo(link.href, { push: true, scroll: true });
        });

        window.addEventListener('popstate', () => {
            this.navigateTo(window.location.href, { push: false, scroll: true });
        });

        // Hover Prefetching for instant loads
        document.addEventListener('mouseover', (e) => {
            let link = e.target.closest('a[href]');
            if (!this.shouldHandleClick({ defaultPrevented: false, button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false }, link)) return;
            if (this.prefetchPromises[link.href]) return;

            clearTimeout(this.prefetchTimer);
            this.prefetchTimer = setTimeout(() => {
                this.prefetchPromises[link.href] = this.fetchPage(link.href);
            }, 100);
        });

        document.addEventListener('mouseout', () => {
            clearTimeout(this.prefetchTimer);
        });
    }

    shouldHandleClick(event, link) {
        if (!link) return false;
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
        if (!link.hasAttribute('data-spa')) return false;
        if (link.hasAttribute('download') || (link.getAttribute('target') && link.getAttribute('target') !== '_self')) return false;
        let href = link.getAttribute('href');
        if (!href || href === '#' || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) return false;
        let targetUrl = new URL(link.href, window.location.origin);
        if (targetUrl.origin !== window.location.origin) return false;
        return true;
    }

    normalizePath(pathname) {
        if (!pathname) return '/';
        if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1);
        return pathname;
    }

    updateActiveNav() {
        let currentPath = this.normalizePath(window.location.pathname);
        document.querySelectorAll('a[data-spa]').forEach((link) => {
            let linkPath = this.normalizePath(new URL(link.href, window.location.origin).pathname);
            link.classList.toggle('active', linkPath === currentPath);
        });
    }

    // ─── Progress Bar ────────────────────────────────────────────
    // Injects a slim animated bar at the top of the page (like YouTube/GitHub).
    // Updated: 2026-06-15T17:16:00+06:00
    _injectProgressBarCSS() {
        if (!this.progressBar) return;
        if (document.getElementById('jarir-spa-progress-style')) return;

        let style = document.createElement('style');
        style.id = 'jarir-spa-progress-style';
        style.setAttribute('data-spa-layout-style', ''); // mark as layout so it's never removed
        style.textContent = `
            .jarir-spa-progress {
                position: fixed;
                top: 0;
                left: 0;
                width: 0%;
                height: 3px;
                background: ${this.progressBarColor};
                z-index: 99999;
                transition: width 0.3s ease;
                box-shadow: 0 0 8px rgba(79, 70, 229, 0.5);
                pointer-events: none;
            }
            .jarir-spa-progress.jarir-spa-progress--active {
                width: 85%;
                transition: width 8s cubic-bezier(0.1, 0.05, 0, 1);
            }
            .jarir-spa-progress.jarir-spa-progress--done {
                width: 100%;
                transition: width 0.15s ease;
                opacity: 0;
                transition: width 0.15s ease, opacity 0.4s ease 0.15s;
            }
        `;
        document.head.appendChild(style);
    }

    _showProgress() {
        if (!this.progressBar) return;
        // Remove any existing bar
        this._hideProgress();
        let bar = document.createElement('div');
        bar.className = 'jarir-spa-progress';
        document.body.appendChild(bar);
        this._progressEl = bar;
        // Force reflow then activate
        bar.offsetWidth; // eslint-disable-line no-unused-expressions
        requestAnimationFrame(() => {
            bar.classList.add('jarir-spa-progress--active');
        });
    }

    _completeProgress() {
        if (!this.progressBar || !this._progressEl) return;
        let bar = this._progressEl;
        bar.classList.remove('jarir-spa-progress--active');
        bar.classList.add('jarir-spa-progress--done');
        setTimeout(() => {
            if (bar.parentNode) bar.parentNode.removeChild(bar);
            if (this._progressEl === bar) this._progressEl = null;
        }, 600);
    }

    _hideProgress() {
        if (this._progressEl && this._progressEl.parentNode) {
            this._progressEl.parentNode.removeChild(this._progressEl);
            this._progressEl = null;
        }
    }

    // ─── CSS Scoping — Style Lifecycle ───────────────────────────
    // Removes old page-specific styles, injects new ones.
    // Layout styles (marked with data-spa-layout-style) are never touched.
    // Updated: 2026-06-15T17:16:00+06:00
    _swapStyles(newStylesHtml) {
        // 1. Remove previously injected page-specific styles
        this._injectedStyles.forEach((el) => {
            if (el.parentNode) el.parentNode.removeChild(el);
        });
        this._injectedStyles = [];

        // 2. Inject new page-specific styles
        if (!newStylesHtml || !newStylesHtml.trim()) return;

        let temp = document.createElement('div');
        temp.innerHTML = newStylesHtml;
        let styleTags = temp.querySelectorAll('style');
        styleTags.forEach((tag) => {
            // Skip layout styles (shouldn't be in payload, but safety check)
            if (tag.hasAttribute('data-spa-layout-style')) return;
            let fresh = document.createElement('style');
            fresh.setAttribute('data-spa-page-style', ''); // mark as page-specific
            fresh.textContent = tag.textContent;
            document.head.appendChild(fresh);
            this._injectedStyles.push(fresh);
        });
    }

    // ─── Script Execution ────────────────────────────────────────
    // Properly executes scripts after innerHTML swap.
    // innerHTML doesn't execute <script> tags — we clone them into live elements.
    // Updated: 2026-06-15T17:16:00+06:00
    _executeContentScripts() {
        if (!this.contentEl) return;
        let scripts = this.contentEl.querySelectorAll('script');
        scripts.forEach((deadScript) => {
            let liveScript = document.createElement('script');
            // Copy all attributes
            Array.from(deadScript.attributes).forEach((attr) => {
                liveScript.setAttribute(attr.name, attr.value);
            });
            liveScript.textContent = deadScript.textContent;
            deadScript.parentNode.replaceChild(liveScript, deadScript);
        });
    }

    _executePayloadScripts(scriptHtml) {
        if (!scriptHtml || !scriptHtml.trim()) return;
        let temp = document.createElement('div');
        temp.innerHTML = scriptHtml;
        let scripts = temp.querySelectorAll('script');
        scripts.forEach((tag) => {
            // Skip layout scripts (shouldn't be in payload, but safety check)
            if (tag.hasAttribute('data-spa-layout-script')) return;
            try {
                let liveScript = document.createElement('script');
                Array.from(tag.attributes).forEach((attr) => {
                    liveScript.setAttribute(attr.name, attr.value);
                });
                liveScript.textContent = tag.textContent;
                document.body.appendChild(liveScript);
                // Clean up after execution
                setTimeout(() => {
                    if (liveScript.parentNode) liveScript.parentNode.removeChild(liveScript);
                }, 0);
            } catch (e) {
                console.warn('JarirSpa: Script execution error:', e);
            }
        });
    }

    // ─── Page Transition ─────────────────────────────────────────
    // Subtle fade-out / fade-in on content swap.
    // Updated: 2026-06-15T17:16:00+06:00
    _fadeOut() {
        if (!this.transition) return Promise.resolve();
        return new Promise((resolve) => {
            this.contentEl.style.transition = `opacity ${this.transitionDuration}ms ease`;
            this.contentEl.style.opacity = '0';
            setTimeout(resolve, this.transitionDuration);
        });
    }

    _fadeIn() {
        if (!this.transition) return;
        this.contentEl.style.opacity = '0';
        // Force reflow
        this.contentEl.offsetWidth; // eslint-disable-line no-unused-expressions
        this.contentEl.style.transition = `opacity ${this.transitionDuration}ms ease`;
        this.contentEl.style.opacity = '1';
        // Clean up inline styles after transition
        setTimeout(() => {
            this.contentEl.style.transition = '';
            this.contentEl.style.opacity = '';
        }, this.transitionDuration + 50);
    }

    // ─── Meta Tag Updates ────────────────────────────────────────
    // Updates <meta> description and og tags on navigation.
    // Updated: 2026-06-15T17:16:00+06:00
    _updateMeta(meta) {
        if (!meta || typeof meta !== 'object') return;
        Object.keys(meta).forEach((name) => {
            let selector = name.startsWith('og:')
                ? `meta[property="${name}"]`
                : `meta[name="${name}"]`;
            let el = document.querySelector(selector);
            if (el) {
                el.setAttribute('content', meta[name]);
            } else {
                // Create the meta tag if it doesn't exist
                let newMeta = document.createElement('meta');
                if (name.startsWith('og:')) {
                    newMeta.setAttribute('property', name);
                } else {
                    newMeta.setAttribute('name', name);
                }
                newMeta.setAttribute('content', meta[name]);
                document.head.appendChild(newMeta);
            }
        });
    }

    // ─── Fetch Page ──────────────────────────────────────────────
    async fetchPage(url) {
        let headers = { 'Accept': 'text/html, application/json' };

        if (this.mode === 'json') {
            headers['X-Frontend-SPA'] = 'true';
            headers['Accept'] = 'application/json';
        }

        let response = await fetch(url, {
            method: 'GET',
            headers: headers,
            credentials: 'same-origin'
        });

        if (!response.ok) throw new Error('Bad response');

        if (this.mode === 'json') {
            return await response.json();
        } else {
            // HTML mode — full client-side parsing with style & script extraction
            // Updated: 2026-06-15T17:16:00+06:00
            let htmlText = await response.text();
            let parser = new DOMParser();
            let doc = parser.parseFromString(htmlText, 'text/html');

            let contentEl = doc.querySelector(this.contentSelector);
            let content = contentEl ? contentEl.innerHTML : '';

            // Extract page-specific styles (exclude layout styles)
            let styles = [];
            doc.querySelectorAll('style:not([data-spa-layout-style])').forEach((s) => {
                styles.push(s.outerHTML);
            });

            // Extract page-specific inline scripts (exclude layout scripts and external src)
            let scripts = [];
            doc.querySelectorAll('script:not([data-spa-layout-script]):not([src])').forEach((s) => {
                scripts.push(s.outerHTML);
            });

            // Extract meta tags for updates
            let meta = {};
            doc.querySelectorAll('meta[name], meta[property]').forEach((m) => {
                let key = m.getAttribute('property') || m.getAttribute('name');
                let val = m.getAttribute('content');
                if (key && val) meta[key] = val;
            });

            return {
                title: doc.title,
                content: content,
                style: styles.join('\n'),
                script: scripts.join('\n'),
                meta: meta
            };
        }
    }

    // ─── Navigate ────────────────────────────────────────────────
    async navigateTo(url, options = {}) {
        let shouldPush = options.push !== false;
        let shouldScroll = options.scroll !== false;

        if (this.navigating) return;
        this.navigating = true;

        if (this.requestController) this.requestController.abort();
        this.requestController = new AbortController();

        this._showProgress();

        try {
            let payload = null;
            if (this.prefetchPromises[url]) {
                payload = await this.prefetchPromises[url];
                delete this.prefetchPromises[url];
            }

            if (!payload) {
                payload = await this.fetchPage(url);
            }

            if (payload.redirect) { window.location.href = payload.redirect; return; }
            if (!payload.content || !payload.content.trim()) { window.location.href = url; return; }

            // Fade out before swap — Updated: 2026-06-15T17:16:00+06:00
            await this._fadeOut();

            // Swap styles BEFORE content so new content renders correctly
            this._swapStyles(payload.style);

            // Replace content
            this.contentEl.innerHTML = payload.content;

            // Execute scripts inside the swapped content
            this._executeContentScripts();

            // Execute payload-level scripts (from JSON mode or extracted in HTML mode)
            this._executePayloadScripts(payload.script);

            // Update title
            if (payload.title && payload.title.trim()) document.title = payload.title;

            // Update meta tags
            this._updateMeta(payload.meta);

            // Fade in after swap — Updated: 2026-06-15T17:16:00+06:00
            this._fadeIn();

            if (shouldPush) history.pushState({ url: url }, '', url);
            if (shouldScroll) window.scrollTo({ top: 0, behavior: 'auto' });

            this.updateActiveNav();
            this._completeProgress();

            // Dispatch custom event for extensibility — Updated: 2026-06-15T17:16:00+06:00
            document.dispatchEvent(new CustomEvent('spa:navigated', {
                detail: { url: url, title: payload.title }
            }));

        } catch (error) {
            this._hideProgress();
            if (error.name !== 'AbortError') window.location.href = url;
        } finally {
            this.navigating = false;
        }
    }
}

window.JarirSpa = JarirSpa;

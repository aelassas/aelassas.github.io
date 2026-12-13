/**
 * Base URL.
 *
 * @type {string}
 */
const base = import.meta.env?.BASE_URL || '/'

/**
 * Current language code used on the website.
 * @type {string}
 */
window.currentLang = 'en'

/**
 * List of supported language codes.
 * @type {string[]}
 */
export const supportedLangs = ['en', 'fr', 'de', 'es', 'pt-br', 'pt-pt', 'it', 'zh', 'ja', 'ko']

/**
 * Aliases mapping generic language codes to supported ones.
 * @type {Object.<string,string>}
 */
const langAliases = { pt: 'pt-pt' }

/**
 * Resolves a language code (or alias) to a supported language code.
 * @param {string|null} code
 * @returns {string|null} The supported language code, or null if unsupported.
 */
export function resolveLang(code) {
  if (!code) return null
  // eslint-disable-next-line security/detect-object-injection
  const resolved = Object.hasOwn(langAliases, code) ? langAliases[code] : code
  return supportedLangs.includes(resolved) ? resolved : null
}

/**
 * Safely reads the stored language preference from localStorage.
 * @returns {string|null}
 */
function getStoredLang() {
  try {
    return localStorage.getItem('lang')
  } catch {
    return null
  }
}

/**
 * Safely stores the selected language preference in localStorage.
 * @param {string} lang
 */
function storeLang(lang) {
  try {
    localStorage.setItem('lang', lang)
  } catch {
    // Storage may be unavailable in privacy-restricted browsing contexts.
  }
}

/**
 * Applies the given translations to all elements with
 * `data-i18n` and `data-i18n-placeholder` attributes.
 * For `data-i18n`, sets `textContent` or `innerHTML` based on content.
 * For `data-i18n-placeholder`, sets the placeholder attribute.
 *
 * @param {Object.<string,string>} translations
 */
export function applyTranslations(translations) {
  window.translations = translations

  // Apply translations for text content (supports HTML)
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n')
    // eslint-disable-next-line security/detect-object-injection
    const translation = translations[key]
    if (!translation) return

    const hasHTML = /<\/?[a-z][\s\S]*>/i.test(translation) || /&[a-z]+;/.test(translation)
    if (hasHTML) {
      el.innerHTML = translation
    } else {
      el.textContent = translation
    }
  })

  // Apply translations for placeholders
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const key = el.getAttribute('data-i18n-placeholder')
    // eslint-disable-next-line security/detect-object-injection
    const translation = translations[key]
    if (translation) {
      el.setAttribute('placeholder', translation)
    }
  })

  // Apply translations for aria-label attributes
  document.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
    const key = el.getAttribute('data-i18n-aria-label')
    // eslint-disable-next-line security/detect-object-injection
    const translation = translations[key]
    if (translation) {
      el.setAttribute('aria-label', translation)
    }
  })
}

/**
 * Highlights the currently selected language button by
 * setting the `data-selected` attribute.
 *
 * @param {string} lang - The language code to highlight.
 */
function highlightSelectedLang(lang) {
  document.querySelectorAll('[data-lang]').forEach(btn => {
    btn.removeAttribute('data-selected')
    if (btn.getAttribute('data-lang') === lang) {
      btn.setAttribute('data-selected', 'true')
    }
  })
}

/**
 * Formats all `<time datetime="YYYY-MM-DD">` elements according to `lang`.
 *
 * @param {string} lang - Target language code.
 */
export function formatLocalizedDates(lang) {
  const formatter = new Intl.DateTimeFormat(lang, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  })

  document.querySelectorAll('time[datetime]').forEach(el => {
    const raw = el.getAttribute('datetime')
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw ?? '')
    if (!match) return

    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
    el.textContent = formatter.format(date)
  })
}

/**
 * Changes the website language to the specified `lang`,
 * fetches corresponding translation JSON,
 * applies translations, updates page title, canonical link, and URL,
 * and highlights the selected language button.
 *
 * @param {string} lang - Language code to switch to.
 * @param {boolean} [keepQueryParam=true] - Whether to include `?lang=xx` in the address bar.
 * @returns {Promise<void>}
 */
export async function setLang(lang, keepQueryParam = true) {
  const targetLang = resolveLang(lang) ?? 'en'

  try {
    // Persist selected language in local storage
    storeLang(targetLang)

    // Update the document's <html lang="..."> attribute
    document.documentElement.lang = targetLang

    // Fetch translations from server
    const res = await fetch(`${base}locales/${targetLang}.json`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const translations = await res.json()

    // Apply translations to the current page
    applyTranslations(translations)

    // Format <time datetime="..."> elements for the active language
    formatLocalizedDates(targetLang)

    // Store current language globally
    window.currentLang = targetLang

    // Set the document <title> using i18n key if available
    const titleEl = document.querySelector('title')
    const titleKey = titleEl?.getAttribute('data-i18n')
    if (titleEl) {
      // eslint-disable-next-line security/detect-object-injection
      if (titleKey && translations[titleKey]) {
        // eslint-disable-next-line security/detect-object-injection
        titleEl.textContent = translations[titleKey]
      } else if (translations['website.title']) {
        document.title = translations['website.title']
      }
    }

    // Update <meta name="description"> content for localized SEO indexing
    const metaDesc = document.querySelector('meta[name="description"]')
    const descKey = metaDesc?.getAttribute('data-i18n-content') || 'website.description'
    // eslint-disable-next-line security/detect-object-injection
    if (metaDesc && translations[descKey]) {
      // eslint-disable-next-line security/detect-object-injection
      metaDesc.setAttribute('content', translations[descKey])
    }

    // Update URL query parameter if requested
    const url = new URL(window.location.href)
    if (keepQueryParam) {
      url.searchParams.set('lang', targetLang)
    } else {
      url.searchParams.delete('lang')
    }

    // Remove any hash fragment from the URL when changing language
    url.hash = ''

    window.history.replaceState({}, '', url)

    // Update <link rel="canonical"> so each language variant is self-canonicalized for indexing
    const canonicalEl = document.querySelector('link[rel="canonical"]')
    if (canonicalEl) {
      const pathname = window.location.pathname.endsWith('/')
        ? window.location.pathname
        : `${window.location.pathname}/`
      const pageUrl = `https://wexdev.com${pathname}`
      const canonicalUrl = keepQueryParam
        ? `${pageUrl}?lang=${targetLang}`
        : pageUrl
      canonicalEl.setAttribute('href', canonicalUrl)
    }

    // Visually highlight the selected language in the UI
    highlightSelectedLang(targetLang)

    // Notify listeners (e.g. dynamic privacy last-updated date) that language changed
    window.dispatchEvent(new CustomEvent('langchange', {
      detail: { lang: targetLang, translations },
    }))
  } catch (err) {
    console.error(`Failed to load ${targetLang} translations:`, err)
  }
}

/**
 * Wrapper around window.location.assign for testability in jsdom.
 * @type {{ assign: (url: string) => void }}
 */
export const navigation = {
  assign: (url) => window.location.assign(url),
}

/**
 * Persists the selected language and reloads the page with `?lang=<targetLang>`
 * so Google Analytics registers a distinct pageview for the new language.
 *
 * @param {string} lang - Language code to switch to.
 * @returns {void}
 */
export function switchLang(lang) {
  const targetLang = resolveLang(lang) ?? 'en'
  storeLang(targetLang)

  const url = new URL(window.location.href)
  url.searchParams.set('lang', targetLang)
  url.hash = ''

  navigation.assign(url.toString())
}

/**
 * Loads initial language.
 * Keeps `?lang` in URL if present on load or changed via dropdown.
 * Strips `?lang` only when visiting root without query params.
 *
 * @returns {Promise<void>}
 */
export async function loadInitialLanguage() {
  document.documentElement.setAttribute('data-loading', '')

  try {
    const params = new URLSearchParams(window.location.search)
    const urlLang = resolveLang(params.get('lang'))
    const storedLang = resolveLang(getStoredLang())

    // Keep ?lang in URL if present in request (aliases such as pt are rewritten to pt-pt)
    await setLang(urlLang ?? storedLang ?? 'en', urlLang !== null)
  } finally {
    document.documentElement.removeAttribute('data-loading')
  }
}

// Listen for browser back/forward buttons or hash changes to reflect language state
window.addEventListener('popstate', () => {
  const params = new URLSearchParams(window.location.search)
  const urlLang = resolveLang(params.get('lang'))
  const storedLang = resolveLang(getStoredLang())

  setLang(urlLang ?? storedLang ?? 'en', urlLang !== null)
})

// Intercept nav anchor link clicks to scroll smoothly without resetting language
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
  anchor.addEventListener('click', (e) => {
    const targetId = anchor.getAttribute('href')
    if (targetId === '#') return

    const targetElem = document.querySelector(targetId)
    if (targetElem) {
      e.preventDefault()

      // Smooth scroll to target
      targetElem.scrollIntoView({ behavior: 'smooth' })

      // Properly construct URL with query params BEFORE hash
      const url = new URL(window.location.href)
      url.hash = targetId

      window.history.pushState({}, '', url)
    }
  })
})

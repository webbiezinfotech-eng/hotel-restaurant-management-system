/*
 * Runtime configuration — edit after uploading, no rebuild needed.
 *
 * BASE_PATH : the folder the app is installed in, as it appears in the URL.
 *             ''            → https://example.com/
 *             '/hotel'      → https://example.com/hotel/
 * API_BASE  : optional. Defaults to BASE_PATH + '/backend'. Only set it if the
 *             PHP backend lives somewhere else (e.g. another domain).
 */
window.APP_CONFIG = {
  BASE_PATH: '/Restaurant',
}

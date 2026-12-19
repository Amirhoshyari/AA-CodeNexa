
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function createCsrfProtection(allowedOrigins = []) {
  const originAllowlist = new Set(allowedOrigins);

  return function csrfProtection(req, res, next) {
    const method = req.method.toUpperCase();

    // Read-only and preflight requests do not change application state.
    if (SAFE_METHODS.has(method)) {
      return next();
    }

    const origin = req.get('origin');
    const fetchSite = (req.get('sec-fetch-site') || '').toLowerCase();

    // Reject cross-site browser requests.
    if (fetchSite === 'cross-site') {
      return res.status(403).json({
        success: false,
        message: 'درخواست بین‌مبدأیی غیرمجاز است.',
      });
    }

    // Reject null and untrusted browser origins.
    if (origin && (origin === 'null' || !originAllowlist.has(origin))) {
      return res.status(403).json({
        success: false,
        message: 'مبدأ درخواست مجاز نیست.',
      });
    }

    // Requests without Origin remain available to non-browser API clients.
    return next();
  };
}

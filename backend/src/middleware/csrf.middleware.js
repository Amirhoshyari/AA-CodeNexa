const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function createCsrfProtection(allowedOrigins = []) {
  const originAllowlist = new Set(allowedOrigins);

  return function csrfProtection(req, res, next) {
    const method = req.method.toUpperCase();

    if (SAFE_METHODS.has(method)) {
      return next();
    }

    const origin = req.get('origin');
    const fetchSite = (req.get('sec-fetch-site') || '').toLowerCase();

    if (origin && (origin === 'null' || !originAllowlist.has(origin))) {
      return res.status(403).json({
        success: false,
        message: 'Origin not allowed.',
      });
    }

    if (fetchSite === 'cross-site' && !origin) {
      return res.status(403).json({
        success: false,
        message: 'Cross-site request rejected.',
      });
    }

    return next();
  };
}
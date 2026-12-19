
export function notFoundHandler(req, res) {
  return res.status(404).json({
    success: false,
    message: 'مسیر موردنظر پیدا نشد.',
  });
}

export function errorHandler(error, req, res, next) {
  console.error('API Error:', {
    message: error.message,
    name: error.name,
    status: error.statusCode || error.status || 500,
  });

  if (res.headersSent) {
    return next(error);
  }

  const rawStatus = Number(error.statusCode || error.status || 500);

  const statusCode =
    Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus < 600
      ? rawStatus
      : 500;

  const publicMessages = {
    400: 'درخواست ارسالی معتبر نیست.',
    401: 'برای دسترسی ابتدا وارد حساب کاربری شوید.',
    403: 'شما اجازه دسترسی به این بخش را ندارید.',
    404: 'منبع موردنظر پیدا نشد.',
    409: 'این درخواست با وضعیت فعلی اطلاعات سازگار نیست.',
    413: 'حجم اطلاعات ارسالی بیش از حد مجاز است.',
    415: 'نوع اطلاعات ارسالی پشتیبانی نمی‌شود.',
    422: 'اطلاعات ارسالی قابل پردازش نیست.',
    429: 'تعداد درخواست‌ها بیش از حد مجاز است.',
  };

  const message =
    statusCode >= 500
      ? 'خطای داخلی سرور رخ داده است.'
      : error.publicMessage || publicMessages[statusCode] ||
        'درخواست قابل پردازش نیست.';

  return res.status(statusCode).json({
    success: false,
    message,
  });
}

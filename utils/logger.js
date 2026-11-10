const formatTimestamp = () => new Date().toISOString();

export const logger = {
  info: (message, meta = {}) => {
    console.log(`[${formatTimestamp()}] [INFO] ${message}`, Object.keys(meta).length ? meta : "");
  },

  warn: (message, meta = {}) => {
    console.warn(`[${formatTimestamp()}] [WARN] ${message}`, Object.keys(meta).length ? meta : "");
  },

  error: (message, error = null, meta = {}) => {
    console.error(`[${formatTimestamp()}] [ERROR] ${message}`, error?.message || error || "", Object.keys(meta).length ? meta : "");
    if (error?.stack && process.env.NODE_ENV !== "production") {
      console.error(error.stack);
    }
  },

  // Security event logging (auditing sensitive operations)
  security: (event, details = {}) => {
    console.warn(`[${formatTimestamp()}] [SECURITY AUDIT] Event: '${event}'`, JSON.stringify(details));
  },
};

export default logger;

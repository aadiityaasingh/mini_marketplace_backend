// Recursively sanitize in place to support plain objects, arrays, and Express 5 getter-only properties (such as req.query)
const sanitizeInPlace = (target) => {
  if (!target || typeof target !== "object") {
    return;
  }

  if (Array.isArray(target)) {
    for (let i = 0; i < target.length; i++) {
      if (typeof target[i] === "string") {
        target[i] = target[i].trim();
      } else if (typeof target[i] === "object" && target[i] !== null) {
        sanitizeInPlace(target[i]);
      }
    }
    return;
  }

  for (const key of Object.keys(target)) {
    // Strip keys starting with '$' (NoSQL operators) or containing '.' (MongoDB key traversal)
    if (key.startsWith("$") || key.includes(".")) {
      delete target[key];
    } else if (typeof target[key] === "string") {
      target[key] = target[key].trim();
    } else if (typeof target[key] === "object" && target[key] !== null) {
      sanitizeInPlace(target[key]);
    }
  }
};

// Express middleware to sanitize req.body, req.query, and req.params
export const sanitizeInput = (req, res, next) => {
  if (req.body && typeof req.body === "object") {
    sanitizeInPlace(req.body);
  }

  if (req.query && typeof req.query === "object") {
    sanitizeInPlace(req.query);
  }

  if (req.params && typeof req.params === "object") {
    sanitizeInPlace(req.params);
  }

  next();
};

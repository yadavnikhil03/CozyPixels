const express = require('express');
const cors = require('cors');
const path = require('path');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 3001;

// Security: Enable Helmet for security headers with safe defaults for CozyPixels
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "https://cdn.jsdelivr.net", "https://raw.githubusercontent.com", "https://cozy-pixels.onrender.com"],
      mediaSrc: ["'self'", "https://cdn.jsdelivr.net", "https://raw.githubusercontent.com", "https://cozy-pixels.onrender.com"],
      connectSrc: ["'self'", "https://cdn.jsdelivr.net", "https://cozypixels.eu.org", "https://cozy-pixels.onrender.com"]
    }
  },
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// Security: Implement rate limiting to prevent resource exhaustion
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too Many Requests',
    message: 'Too many requests from this IP, please try again after 15 minutes.'
  }
});

app.use('/api/', apiLimiter);

// Security: Restrict CORS to trusted origins only
const allowedOrigins = [
  'https://cozy-pixels.vercel.app',
  'https://cozypixels.eu.org',
  'http://localhost:3000',
  'http://localhost:4321',
  'http://localhost:5176',
  'http://localhost:1420'
];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, origin);
    } else {
      callback(null, false);
    }
  },
  credentials: false,
  optionsSuccessStatus: 200
}));

// Security: Path traversal protection for static files
const staticDir = path.join(__dirname, '..', 'frontend', 'public');

// Secure static file serving with path validation
app.use('/static', (req, res, next) => {
  const requestedPath = path.normalize(req.path).replace(/^\//, '');
  const fullPath = path.join(staticDir, requestedPath);

  // Security check: ensure path stays within static directory
  if (!fullPath.startsWith(staticDir)) {
    return res.status(403).send('Access denied');
  }

  // Serve file securely
  express.static(staticDir)(req, res, next);
});

app.use(express.static(staticDir));

const allWallpapers = require('./wallpapers.json');
const MAX_PAGE_SIZE = 100;
const MAX_SEARCH_LENGTH = 100;

function getQueryString(value, name) {
  if (value === undefined) return { value: undefined };
  if (typeof value !== 'string') {
    return { error: `${name} must be a string` };
  }
  const normalized = value.trim();
  if ((name === 'search' || name === 'q') && normalized.length > MAX_SEARCH_LENGTH) {
    return { error: `${name} must be ${MAX_SEARCH_LENGTH} characters or less` };
  }
  return { value: normalized };
}

function filterWallpapers({ category, search }) {
  let filtered = allWallpapers;
  if (category) {
    filtered = filtered.filter(w => w.category.toLowerCase() === category.toLowerCase());
  }
  if (search) {
    const query = search.toLowerCase();
    filtered = filtered.filter(w =>
      w.name.toLowerCase().includes(query) ||
      w.category.toLowerCase().includes(query)
    );
  }
  return filtered;
}

function parsePositiveInteger(value) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

app.get('/', (req, res) => {
  res.json({ status: 'ok', message: 'CozyPixels API is running smoothly on Render!' });
});

app.get('/wallpapers', (req, res) => {
  res.json(allWallpapers);
});


app.get('/api/wallpapers', (req, res) => {
  const { page, limit } = req.query;
  const searchResult = getQueryString(req.query.search, 'search');
  const categoryResult = getQueryString(req.query.category, 'category');
  if (searchResult.error) {
    return res.status(400).json({ error: 'Invalid search query', message: searchResult.error });
  }
  if (categoryResult.error) {
    return res.status(400).json({ error: 'Invalid category', message: categoryResult.error });
  }

  const hasPage = page !== undefined;
  const hasLimit = limit !== undefined;
  if (hasPage !== hasLimit) {
    return res.status(400).json({
      error: 'Invalid pagination parameters',
      message: 'Page and limit must be provided together'
    });
  }

  const filtered = filterWallpapers({
    category: categoryResult.value,
    search: searchResult.value
  });
  if (hasPage) {
    const p = parsePositiveInteger(page);
    const l = parsePositiveInteger(limit);
    if (!p || !l || l > MAX_PAGE_SIZE || !Number.isSafeInteger((p - 1) * l)) {
      return res.status(400).json({
        error: 'Invalid pagination parameters',
        message: `Page and limit must be positive integers; limit cannot exceed ${MAX_PAGE_SIZE}`
      });
    }
    const start = (p - 1) * l;
    res.json({ wallpapers: filtered.slice(start, start + l), total: filtered.length, page: p, limit: l });
  } else {
    res.json(filtered);
  }
});

app.get('/api/categories', (req, res) => {
  const cats = [...new Set(allWallpapers.map(w => w.category))];
  res.json(cats);
});

app.get('/api/collection/:name', (req, res) => {
  const name = req.params.name;

  // Validate category name input
  if (!name || typeof name !== 'string') {
    return res.status(400).json({
      error: 'Invalid category name',
      message: 'Category name must be a non-empty string'
    });
  }

  const filtered = allWallpapers.filter(w => w.category.toLowerCase() === name.toLowerCase());
  res.json(filtered);
});

app.get('/api/wallpapers/search', (req, res) => {
  const queryResult = getQueryString(req.query.q, 'q');
  if (queryResult.error) {
    return res.status(400).json({
      error: 'Invalid search query',
      message: queryResult.error
    });
  }
  res.json(filterWallpapers({ search: queryResult.value }));
});

// Security: Enhanced error handling middleware
app.use((err, req, res, next) => {
  // Log full error server-side for debugging
  console.error('API Error:', err);

  // Send generic error message to client
  res.status(500).json({
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'An unexpected error occurred'
  });
});

// 404 handler for undefined routes
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Route ${req.path} not found`
  });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server started on port ${PORT}`);
  });
}

module.exports = { app };

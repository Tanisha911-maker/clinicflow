const jwt = require('jsonwebtoken');

// Verifies the user is logged in with a valid JWT token
function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access denied. Please sign in first.' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // { id, email, role }
    next();
  } catch (err) {
    return res.status(403).json({ error: 'Invalid or expired session. Please sign in again.' });
  }
}

// Restricts access strictly to verified Doctors & Clinic Staff
function verifyStaff(req, res, next) {
  if (!req.user || !['admin', 'doctor'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Clinic doctor or staff access required.' });
  }
  next();
}

module.exports = { verifyToken, verifyStaff, verifyAdmin: verifyStaff };
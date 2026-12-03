const verifyAdmin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    return res.status(403).json({ message: 'Akses ditolak. Fitur ini khusus Admin.' });
  }
};

module.exports = verifyAdmin;
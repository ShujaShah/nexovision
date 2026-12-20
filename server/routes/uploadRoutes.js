const express = require('express');
const path = require('path');
const Scan = require('../models/Scan');
const Report = require('../models/Report');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect);
router.use(authorize('doctor', 'admin', 'clinic_admin'));

// Only serve files that belong to a scan or report the user's clinic owns
router.use(async (req, res, next) => {
  try {
    const filePath = decodeURIComponent(req.baseUrl + req.path);
    const scope = req.user.role === 'admin' ? {} : { clinic: req.user.clinic };

    const owned =
      (await Scan.exists({ ...scope, $or: [{ 'files.filePath': filePath }, { filePath }] })) ||
      (await Report.exists({ ...scope, pdfPath: filePath }));

    if (!owned) {
      return res.status(404).json({ success: false, message: 'File not found' });
    }

    // express.static would otherwise mark patient files as publicly cacheable
    res.set('Cache-Control', 'private, no-cache');
    next();
  } catch (error) {
    next(error);
  }
});

router.use(express.static(path.join(__dirname, '..', '..', 'uploads')));

module.exports = router;

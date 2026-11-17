const express = require('express');
const router = express.Router();
const verifyToken = require('../middlewares/verifyToken');
const requireRole = require('../middlewares/requireRole');

const {
    getLegalDocuments,
    getLegalDocument,
    upsertLegalDocument,
} = require('../controllers/legalDocumentController');

// Reads are public — the app shows these on signup/login, before there's a token.
router.get('/', getLegalDocuments);
router.get('/:type', getLegalDocument);

// App-wide content — only the Super Admin edits it.
router.put('/:type', verifyToken, requireRole('platform_admin'), upsertLegalDocument);

module.exports = router;

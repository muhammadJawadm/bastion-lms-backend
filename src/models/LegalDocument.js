const mongoose = require('mongoose');

// App-wide legal pages (Privacy Policy, Terms & Conditions, Third-Party
// Licenses) — one document per type, the same for every company. content is
// HTML written in a rich text editor and stored as-is.
const LEGAL_DOCUMENT_TYPES = {
    'privacy-policy': 'Privacy Policy',
    'terms-and-conditions': 'Terms & Conditions',
    'third-party-licenses': 'Third-Party Licenses',
};

const legalDocumentSchema = new mongoose.Schema({
    type: {
        type: String,
        enum: Object.keys(LEGAL_DOCUMENT_TYPES),
        required: true,
        unique: true,
    },
    title: {
        type: String,
        required: true,
    },
    content: {
        type: String,
        default: '',
    },
    updatedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
    },
},
    { timestamps: true }
);

module.exports = mongoose.model('LegalDocument', legalDocumentSchema);
module.exports.LEGAL_DOCUMENT_TYPES = LEGAL_DOCUMENT_TYPES;

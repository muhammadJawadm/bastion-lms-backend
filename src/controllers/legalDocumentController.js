const LegalDocument = require("../models/LegalDocument");
const { LEGAL_DOCUMENT_TYPES } = LegalDocument;

const isValidType = (type) => Object.prototype.hasOwnProperty.call(LEGAL_DOCUMENT_TYPES, type);

// GET /legal-documents   (public)
// The three documents without their (large) HTML body — for a "Legal" menu.
// A document nobody has written yet still shows up, with updatedAt: null.
exports.getLegalDocuments = async (req, res) => {
    try {
        const docs = await LegalDocument.find().select("-content").lean();
        const byType = Object.fromEntries(docs.map((d) => [d.type, d]));

        const data = Object.entries(LEGAL_DOCUMENT_TYPES).map(([type, defaultTitle]) => ({
            type,
            title: byType[type] ? byType[type].title : defaultTitle,
            updatedAt: byType[type] ? byType[type].updatedAt : null,
        }));

        res.status(200).json({ success: true, data });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Server error" });
    }
};

// GET /legal-documents/:type   (public — needed on signup, before any login)
// type: privacy-policy | terms-and-conditions | third-party-licenses
// Returns the HTML in `content`. If it hasn't been written yet: 200 with
// empty content, so the app can render one "nothing here yet" state.
exports.getLegalDocument = async (req, res) => {
    const { type } = req.params;
    if (!isValidType(type)) {
        return res.status(404).json({ message: "Unknown document type" });
    }

    try {
        const doc = await LegalDocument.findOne({ type }).lean();
        res.status(200).json({
            success: true,
            data: {
                type,
                title: doc ? doc.title : LEGAL_DOCUMENT_TYPES[type],
                content: doc ? doc.content : "",
                updatedAt: doc ? doc.updatedAt : null,
            },
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Server error" });
    }
};

// PUT /legal-documents/:type   (platform_admin only — route-gated)
// Creates or replaces the document. Body: { content: "<h1>…</h1>", title? }
exports.upsertLegalDocument = async (req, res) => {
    const { type } = req.params;
    const { content, title } = req.body;

    if (!isValidType(type)) {
        return res.status(404).json({ message: "Unknown document type" });
    }
    if (typeof content !== "string") {
        return res.status(400).json({ message: "content (HTML string) is required" });
    }
    if (title !== undefined && (typeof title !== "string" || !title.trim())) {
        return res.status(400).json({ message: "title must be a non-empty string" });
    }

    try {
        const update = { $set: { content, updatedBy: req.user.id } };
        // a title sent now wins; otherwise a brand-new document gets the default one
        // (the filter already supplies `type` on insert)
        if (title) update.$set.title = title.trim();
        else update.$setOnInsert = { title: LEGAL_DOCUMENT_TYPES[type] };

        const doc = await LegalDocument.findOneAndUpdate({ type }, update, {
            new: true,
            upsert: true,
            runValidators: true,
        }).lean();

        res.status(200).json({
            success: true,
            message: "Document saved successfully",
            data: { type: doc.type, title: doc.title, content: doc.content, updatedAt: doc.updatedAt },
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Server error" });
    }
};

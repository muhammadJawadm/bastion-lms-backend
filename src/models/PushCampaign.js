const mongoose = require('mongoose');

// History of the pushes a Super Admin sent by hand (automatic ones like
// "course assigned" aren't recorded here).
const pushCampaignSchema = new mongoose.Schema({
    title: { type: String, required: true },
    body: { type: String, required: true },
    audience: {
        type: String,
        enum: ['all', 'company', 'users'],
        required: true,
    },
    companyId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
    },
    userIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    sentBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    status: {
        type: String,
        enum: ['sending', 'sent', 'failed'],
        default: 'sending',
    },
    // people targeted (each gets an in-app notification) …
    recipientCount: { type: Number, default: 0 },
    // … of whom this many had at least one registered device
    usersWithDevice: { type: Number, default: 0 },
    // per-device delivery results as reported by Firebase
    deviceCount: { type: Number, default: 0 },
    successCount: { type: Number, default: 0 },
    failureCount: { type: Number, default: 0 },
    // distinct Firebase error codes, for working out why sends failed
    errorCodes: [{ type: String }],
},
    { timestamps: true }
);

module.exports = mongoose.model('PushCampaign', pushCampaignSchema);

const mongoose = require('mongoose');

// One row per installed app (FCM registration token). A user can have several
// devices; a token belongs to only one user at a time, so when someone else
// logs in on the same phone the row is moved to them.
const deviceTokenSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true,
    },
    token: {
        type: String,
        required: true,
        unique: true,
    },
    platform: {
        type: String,
        enum: ['android', 'ios', 'web'],
        // optional, informational only — sending works the same for all
    },
},
    { timestamps: true }
);

module.exports = mongoose.model('DeviceToken', deviceTokenSchema);

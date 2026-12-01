const Notification = require("../models/Notification");
const User = require("../models/User");
const DeviceToken = require("../models/DeviceToken");
const { sendPushToUsers } = require("../utils/pushService");

// Internal helper — other controllers call this to raise a notification
// (course assigned, form assigned, certificate issued, safety flag, etc.).
// Not a route. Checks the recipient's own notificationSettings first and
// silently skips if they've turned that category off; never throws, so a
// notification failure can't take down the action that triggered it.
const SETTINGS_KEY_FOR_TYPE = {
    course: 'courseAssignmentAlert',
    form: 'formAssignmentAlert',
    completion: 'completionNotification',
    safety: 'safetyTaskAlert',
    deadline: 'deadlineReminder',
};

// Creates the in-app notification AND pushes it to the user's devices.
exports.createNotificationIfEnabled = async ({ userId, settingCategory, title, body, type, buttonText, redirectTo, redirectId, companyId }) => {
    try {
        const settingKey = SETTINGS_KEY_FOR_TYPE[settingCategory];
        if (settingKey) {
            const user = await User.findById(userId).select('notificationSettings');
            if (!user) return null;
            const enabled = user.notificationSettings ? user.notificationSettings[settingKey] : true;
            if (enabled === false) return null;
        }

        const notification = await Notification.create({
            userId,
            companyId: companyId || null,
            title,
            body: body || null,
            type: type || 'default',
            buttonText: buttonText || null,
            redirectTo: redirectTo || null,
            redirectId: redirectId || null,
        });

        // not awaited — the request that triggered this shouldn't wait on Firebase
        sendPushToUsers([userId], {
            title,
            body,
            data: {
                notificationID: notification._id,
                type: notification.type,
                redirectTo: notification.redirectTo,
                redirectId: notification.redirectId,
            },
        }).catch((error) => console.error('Failed to send push:', error.message));

        return notification;
    } catch (error) {
        console.error('Failed to create notification:', error.message);
        return null;
    }
};

// GET /notifications?perPage=&pageNo=
// Fetching the list marks every notification returned as read — that's
// what makes isNew flip from true to false between the first fetch and
// later ones (the badge count comes from counting isNew:true beforehand).
exports.getNotifications = async (req, res) => {
    try {
        const limit = parseInt(req.query.perPage, 10) || 20;
        const page = parseInt(req.query.pageNo, 10) || 1;
        const skip = (page - 1) * limit;

        const filter = { userId: req.user.id };

        const [total, notifications] = await Promise.all([
            Notification.countDocuments(filter),
            Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
        ]);

        const data = notifications.map((n) => ({
            notificationID: n._id,
            createdAt: n.createdAt,
            title: n.title,
            body: n.body,
            isNew: !n.isRead,
            type: n.type,
            buttonText: n.buttonText,
            redirectTo: n.redirectTo,
            redirectId: n.redirectId,
        }));

        const unreadIds = notifications.filter((n) => !n.isRead).map((n) => n._id);
        if (unreadIds.length) {
            await Notification.updateMany({ _id: { $in: unreadIds } }, { $set: { isRead: true } });
        }

        res.status(200).json({
            success: true,
            data,
            pagination: { perPage: limit, pageNo: page, total, totalPages: Math.ceil(total / limit) },
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Server error" });
    }
};

// GET /notifications/unread-count — for the badge. Unlike the list, this
// doesn't mark anything as read.
exports.getUnreadCount = async (req, res) => {
    try {
        const unreadCount = await Notification.countDocuments({ userId: req.user.id, isRead: false });
        res.status(200).json({ success: true, data: { unreadCount } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Server error" });
    }
};

// the FCM token may be sent as `fcmToken` (or `token`)
const readFcmToken = (body) => {
    const value = (body && (body.fcmToken || body.token)) || "";
    return typeof value === "string" ? value.trim() : "";
};

// POST /notifications/device-token   { fcmToken, platform?: android|ios|web }
// Saves/updates the caller's FCM token (the user comes from the auth JWT).
// The app calls this after login and whenever Firebase rotates the token.
// Safe to repeat; a token already held by another account moves to the caller.
exports.registerDeviceToken = async (req, res) => {
    const token = readFcmToken(req.body);
    const platform = req.body && req.body.platform;
    if (!token) {
        return res.status(400).json({ message: "fcmToken is required" });
    }
    if (platform && !["android", "ios", "web"].includes(platform)) {
        return res.status(400).json({ message: "platform must be android, ios or web" });
    }

    try {
        const update = { userId: req.user.id };
        if (platform) update.platform = platform;

        await DeviceToken.findOneAndUpdate(
            { token },
            { $set: update },
            { upsert: true, new: true, runValidators: true }
        );
        res.status(200).json({ success: true, message: "FCM token saved" });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Server error" });
    }
};

// DELETE /notifications/device-token   { fcmToken }
// The app calls this on logout (BEFORE dropping the auth token), so the phone
// stops receiving this account's pushes. Only removes the caller's own.
exports.removeDeviceToken = async (req, res) => {
    const token = readFcmToken(req.body);
    if (!token) {
        return res.status(400).json({ message: "fcmToken is required" });
    }

    try {
        await DeviceToken.deleteOne({ token, userId: req.user.id });
        res.status(200).json({ success: true, message: "Device removed" });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Server error" });
    }
};

// GET /notifications/settings
exports.getNotificationSettings = async (req, res) => {
    try {
        const user = await User.findById(req.user.id).select('notificationSettings');
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }
        res.status(200).json({ success: true, data: user.notificationSettings });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Server error" });
    }
};

// PATCH /notifications/settings — each toggle is independent, send only what changed
exports.updateNotificationSettings = async (req, res) => {
    try {
        const {
            courseAssignmentAlert,
            deadlineReminder,
            completionNotification,
            safetyTaskAlert,
            formAssignmentAlert,
        } = req.body;

        const user = await User.findById(req.user.id);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        const settings = user.notificationSettings;
        if (courseAssignmentAlert !== undefined) settings.courseAssignmentAlert = courseAssignmentAlert;
        if (deadlineReminder !== undefined) settings.deadlineReminder = deadlineReminder;
        if (completionNotification !== undefined) settings.completionNotification = completionNotification;
        if (safetyTaskAlert !== undefined) settings.safetyTaskAlert = safetyTaskAlert;
        if (formAssignmentAlert !== undefined) settings.formAssignmentAlert = formAssignmentAlert;
        await user.save();

        res.status(200).json({ success: true, message: "Notification settings updated successfully", data: user.notificationSettings });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Server error" });
    }
};

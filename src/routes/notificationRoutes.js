const express = require('express');
const router = express.Router();
const verifyToken = require('../middlewares/verifyToken');

const {
    getNotifications,
    getNotificationSettings,
    updateNotificationSettings,
    getUnreadCount,
    registerDeviceToken,
    removeDeviceToken,
} = require('../controllers/notificationController');

// all self-scoped (req.user.id) — any role. Declared before nothing needs
// ":id" here, so no ordering concerns.
router.get('/', verifyToken, getNotifications);
router.get('/settings', verifyToken, getNotificationSettings);
router.patch('/settings', verifyToken, updateNotificationSettings);
router.get('/unread-count', verifyToken, getUnreadCount);
// push: the app registers its Firebase token on login and removes it on logout
router.post('/device-token', verifyToken, registerDeviceToken);
router.delete('/device-token', verifyToken, removeDeviceToken);

module.exports = router;

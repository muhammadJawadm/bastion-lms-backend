const DeviceToken = require('../models/DeviceToken');
const { getMessagingClient } = require('../config/firebase');

const FCM_BATCH_SIZE = 500; // hard limit of one multicast call
// codes that mean the token is permanently dead (app uninstalled, token rotated)
const DEAD_TOKEN_CODES = [
    'messaging/registration-token-not-registered',
    'messaging/invalid-registration-token',
];

// FCM only accepts string values in `data`; empty ones are dropped
const toStringData = (data = {}) =>
    Object.fromEntries(
        Object.entries(data)
            .filter(([, value]) => value !== null && value !== undefined && value !== '')
            .map(([key, value]) => [key, String(value)])
    );

// Sends one push to every registered device of the given users and removes
// tokens Firebase reports as dead. Does NOT check notification settings or
// write in-app notifications — callers do that.
const sendPushToUsers = async (userIds, { title, body, data }) => {
    const result = { deviceCount: 0, usersWithDevice: 0, successCount: 0, failureCount: 0, errorCodes: [] };

    const messaging = getMessagingClient();
    if (!messaging) return result;

    const devices = await DeviceToken.find({ userId: { $in: userIds } }).select('token userId').lean();
    result.deviceCount = devices.length;
    result.usersWithDevice = new Set(devices.map((d) => String(d.userId))).size;

    const errorCodes = new Set();
    const deadTokens = [];

    for (let i = 0; i < devices.length; i += FCM_BATCH_SIZE) {
        const tokens = devices.slice(i, i + FCM_BATCH_SIZE).map((d) => d.token);
        try {
            const response = await messaging.sendEachForMulticast({
                tokens,
                notification: body ? { title, body } : { title },
                data: toStringData(data),
                android: { priority: 'high', notification: { sound: 'default' } },
                apns: { payload: { aps: { sound: 'default' } } },
            });
            result.successCount += response.successCount;
            result.failureCount += response.failureCount;
            response.responses.forEach((r, index) => {
                if (r.success) return;
                const code = (r.error && r.error.code) || 'unknown';
                errorCodes.add(code);
                if (DEAD_TOKEN_CODES.includes(code)) deadTokens.push(tokens[index]);
            });
        } catch (error) {
            // a whole batch failing (bad credentials, network) must not stop the rest
            console.error('Push batch failed:', error.code || error.message);
            result.failureCount += tokens.length;
            errorCodes.add(error.code || 'unknown');
        }
    }

    if (deadTokens.length) await DeviceToken.deleteMany({ token: { $in: deadTokens } });
    result.errorCodes = [...errorCodes];
    return result;
};

module.exports = { sendPushToUsers };

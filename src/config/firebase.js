const { initializeApp, cert } = require('firebase-admin/app');
const { getMessaging } = require('firebase-admin/messaging');

// The whole service account JSON lives in .env as ONE line, in single quotes
// (a .env value pasted as raw multi-line JSON is silently ignored):
//   FIREBASE_SERVICE_ACCOUNT='{"type":"service_account","project_id":"…", …}'
const loadServiceAccount = () => {
    const json = process.env.FIREBASE_SERVICE_ACCOUNT;
    return json ? JSON.parse(json) : null;
};

let messaging = null;
let initialized = false;

// Lazy, and never throws — a missing or broken key disables push only; the rest
// of the API (including in-app notifications) keeps working. Returns null when
// push isn't available.
const getMessagingClient = () => {
    if (initialized) return messaging;
    initialized = true;

    try {
        const serviceAccount = loadServiceAccount();
        if (!serviceAccount) {
            console.warn('Push notifications disabled: set FIREBASE_SERVICE_ACCOUNT in .env');
            return null;
        }
        messaging = getMessaging(initializeApp({ credential: cert(serviceAccount) }));
        console.log(`Firebase ready for push notifications (project: ${serviceAccount.project_id})`);
    } catch (error) {
        // deliberately not logging the error object — it can echo parts of the key
        console.error(`Push notifications disabled: could not load the Firebase service account (${error.code || error.name})`);
    }
    return messaging;
};

module.exports = { getMessagingClient };

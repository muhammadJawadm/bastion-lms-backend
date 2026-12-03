const jwt = require('jsonwebtoken');
const User = require('../models/User');

const DEACTIVATED_MESSAGE = 'This account has been deactivated.';

// Runs on every protected route. A valid signature isn't enough: the account
// is looked up on each request, so deactivating or deleting a user takes effect
// immediately, not when their token expires.
const verifyToken = async (req, res, next) => {

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ success: false, message: "Token is not valid" });
    }
    const token = authHeader.replace("Bearer ", "");

    if (!token) {
        return res.status(401).json({ success: false, message: "Token is not valid" });
    }

    let decoded;
    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
        return res.status(403).json({ success: false, message: "Token is not valid" });
    }

    try {
        const user = await User.findById(decoded.id).select('isActive');
        if (!user) {
            return res.status(401).json({ success: false, message: "Token is not valid" });
        }
        if (user.isActive === false) {
            return res.status(403).json({ success: false, message: DEACTIVATED_MESSAGE });
        }
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "Server error" });
    }

    req.user = decoded;
    next();
};

module.exports = verifyToken;
module.exports.DEACTIVATED_MESSAGE = DEACTIVATED_MESSAGE;

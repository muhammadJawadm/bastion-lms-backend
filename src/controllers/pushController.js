const mongoose = require("mongoose");
const User = require("../models/User");
const Company = require("../models/Company");
const Notification = require("../models/Notification");
const PushCampaign = require("../models/PushCampaign");
const { getMessagingClient } = require("../config/firebase");
const { sendPushToUsers } = require("../utils/pushService");

const MAX_TITLE = 100;
const MAX_BODY = 500;
const MAX_SELECTED_USERS = 1000;

// POST /admin/push-notifications   (platform_admin only — route-gated)
// { title, body, audience: "all" | "company" | "users", companyId?, userIds? }
// Always targets mobile users (role "user") who are active. Each one gets an
// in-app notification; those with a registered device also get the push. These
// are announcements: none of the five per-user toggles covers them.
exports.sendPushNotification = async (req, res) => {
    const { audience, companyId, userIds } = req.body;
    const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
    const body = typeof req.body.body === "string" ? req.body.body.trim() : "";

    if (!title || !body) {
        return res.status(400).json({ message: "title and body are required" });
    }
    if (title.length > MAX_TITLE || body.length > MAX_BODY) {
        return res.status(400).json({ message: `title is limited to ${MAX_TITLE} characters and body to ${MAX_BODY}` });
    }
    if (!["all", "company", "users"].includes(audience)) {
        return res.status(400).json({ message: "audience must be all, company or users" });
    }
    if (audience === "company" && !mongoose.Types.ObjectId.isValid(companyId)) {
        return res.status(400).json({ message: "A valid companyId is required for audience company" });
    }
    if (audience === "users") {
        if (!Array.isArray(userIds) || !userIds.length || !userIds.every((id) => mongoose.Types.ObjectId.isValid(id))) {
            return res.status(400).json({ message: "userIds must be a non-empty array of user ids for audience users" });
        }
        if (userIds.length > MAX_SELECTED_USERS) {
            return res.status(400).json({ message: `Select at most ${MAX_SELECTED_USERS} users` });
        }
    }
    if (!getMessagingClient()) {
        return res.status(503).json({ message: "Push notifications are not configured on the server" });
    }

    let campaign = null;
    try {
        if (audience === "company" && !(await Company.exists({ _id: companyId }))) {
            return res.status(404).json({ message: "Company not found" });
        }

        const filter = { role: "user", isActive: { $ne: false } };
        if (audience === "company") filter.companyId = companyId;
        if (audience === "users") filter._id = { $in: userIds };

        const recipients = await User.find(filter).select("_id companyId").lean();
        if (!recipients.length) {
            return res.status(400).json({ message: "No active mobile users match this audience" });
        }

        campaign = await PushCampaign.create({
            title,
            body,
            audience,
            companyId: audience === "company" ? companyId : null,
            userIds: audience === "users" ? recipients.map((u) => u._id) : [],
            sentBy: req.user.id,
            recipientCount: recipients.length,
        });

        await Notification.insertMany(recipients.map((u) => ({
            userId: u._id,
            companyId: u.companyId || null,
            title,
            body,
            type: "announcement",
            campaignId: campaign._id,
        })));

        const result = await sendPushToUsers(recipients.map((u) => u._id), {
            title,
            body,
            data: { type: "announcement", campaignId: campaign._id },
        });

        Object.assign(campaign, result);
        // "failed" only when there were devices and not one of them accepted it
        campaign.status = result.deviceCount > 0 && result.successCount === 0 ? "failed" : "sent";
        await campaign.save();

        res.status(201).json({
            success: true,
            message: campaign.status === "sent"
                ? "Notification sent"
                : "Saved to users' in-app notifications, but the push failed on every device",
            data: campaign,
        });
    } catch (error) {
        console.error(error);
        if (campaign) {
            await PushCampaign.updateOne({ _id: campaign._id }, { status: "failed" }).catch(() => {});
        }
        res.status(500).json({ message: "Server error" });
    }
};

// GET /admin/push-notifications?perPage=&pageNo=   (platform_admin only)
// Sent history, newest first.
exports.getPushHistory = async (req, res) => {
    try {
        const limit = Math.min(parseInt(req.query.perPage, 10) || 10, 100);
        const page = Math.max(parseInt(req.query.pageNo, 10) || 1, 1);

        const [total, campaigns] = await Promise.all([
            PushCampaign.countDocuments(),
            PushCampaign.find()
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .select("-userIds")
                .populate("companyId", "name")
                .populate("sentBy", "name email")
                .lean(),
        ]);

        res.status(200).json({
            success: true,
            data: campaigns,
            pagination: { perPage: limit, pageNo: page, total, totalPages: Math.ceil(total / limit) },
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Server error" });
    }
};

require('dotenv').config();
const express = require('express');
const cors = require('cors');

const userRoutes = require('./routes/userRoutes');
const courseRoutes = require('./routes/courseRoutes');
const lessonRoutes = require('./routes/lessonRoutes');
const formRoutes = require('./routes/formRoutes');
const companyRoutes = require('./routes/companyRoutes');
const enrollmentRoutes = require('./routes/enrollmentRoutes');
const adminRoutes = require('./routes/adminRoutes');
const uploadRoutes = require('./routes/uploadRoutes');
const moduleRoutes = require('./routes/moduleRoutes');
const answerSetRoutes = require('./routes/answerSetRoutes');
const certificateRoutes = require('./routes/certificateRoutes');
const formAssignmentRoutes = require('./routes/formAssignmentRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const billingRoutes = require('./routes/billingRoutes');
const webhookRoutes = require('./routes/webhookRoutes');
const legalDocumentRoutes = require('./routes/legalDocumentRoutes');

const app = express();

app.use(cors());

// Stripe webhook needs the raw, unparsed body to verify its signature, so it
// must be mounted before express.json() runs on everything else.
app.use('/webhooks', webhookRoutes);

// 5mb (default is 100kb) — the legal documents are rich-text HTML and the
// third-party licenses one in particular can run long.
app.use(express.json({ limit: '5mb' }));

app.get('/', (req, res) => {
    res.send('Bastion LMS Backend API is running...');
});

app.use('/users', userRoutes);
app.use('/courses', courseRoutes);
app.use('/lessons', lessonRoutes);
app.use('/forms', formRoutes);
app.use('/company', companyRoutes);
app.use('/enrollments', enrollmentRoutes);
app.use('/admin', adminRoutes);
app.use('/uploads', uploadRoutes);
app.use('/modules', moduleRoutes);
app.use('/answer-sets', answerSetRoutes);
app.use('/certificates', certificateRoutes);
app.use('/form-assignments', formAssignmentRoutes);
app.use('/notifications', notificationRoutes);
app.use('/billing', billingRoutes);
app.use('/legal-documents', legalDocumentRoutes);

// 404 fallback — anything not matched above
app.use((req, res) => {
    res.status(404).json({ success: false, message: 'Route not found' });
});

module.exports = app;

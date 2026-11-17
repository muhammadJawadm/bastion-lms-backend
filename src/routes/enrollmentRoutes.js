const express = require('express');
const router = express.Router();
const verifyToken = require('../middlewares/verifyToken');
const requireRole = require('../middlewares/requireRole');

const {
    getEnrollments,
    createEnrollment,
    getEnrollmentById,
    updateEnrollment,
    deleteEnrollment,
    getMyCourses,
    getMyCourseDetails,
    getUserStats,
} = require('../controllers/enrollmentController');

router.get('/', verifyToken, requireRole('client_admin', 'platform_admin'), getEnrollments);
router.post('/', verifyToken, requireRole('client_admin'), createEnrollment);

// "My Courses" — mobile, web, Company Admin and Super Admin can all call this for
// THEIR OWN enrollments (scoped by req.user.id in the controller, not by role).
// Declared before "/:id" so "my-courses" isn't swallowed as an enrollment id.
router.get('/my-courses', verifyToken, requireRole('user', 'client_admin', 'platform_admin'), getMyCourses);
router.get('/my-courses/:courseId', verifyToken, requireRole('user', 'client_admin', 'platform_admin'), getMyCourseDetails);

// Learning stats — own by default; admins can pass ?userId= (company-scoped for client_admin).
// Declared before "/:id" so "stats" isn't swallowed as an enrollment id.
router.get('/stats', verifyToken, requireRole('user', 'client_admin', 'platform_admin'), getUserStats);

// read/update: all three roles can reach these, ownership/company checks happen in the controller
// (platform_admin is view-only, so updateEnrollment 403s it there rather than at the route)
router.get('/:id', verifyToken, getEnrollmentById);
router.patch('/:id', verifyToken, requireRole('client_admin', 'user'), updateEnrollment);
router.delete('/:id', verifyToken, requireRole('client_admin', 'platform_admin'), deleteEnrollment);

module.exports = router;

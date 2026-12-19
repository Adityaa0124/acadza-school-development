const ROLES = Object.freeze({ OWNER: 'superadmin', STAFF: 'staff', TEACHER: 'teacher' });
const COURSES = Object.freeze(['JEE', 'NEET', 'Foundation']);
const PAYMENT_METHODS = Object.freeze(['cash', 'cheque', 'transfer', 'online']);
const DAYS = Object.freeze(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
module.exports = { ROLES, COURSES, PAYMENT_METHODS, DAYS };
